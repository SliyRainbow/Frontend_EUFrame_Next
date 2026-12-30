import { parse } from '@vue/compiler-sfc'
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

interface AstNode {
  type: number
  tag?: string
  props?: AstProp[]
  children?: AstNode[]
  loc?: { start?: { line?: number } }
}

interface AstProp {
  type: number
  name?: string
  arg?: { type: number, content?: string }
  exp?: { type: number, content?: string }
}

function collectVueFiles(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) collectVueFiles(full, out)
    else if (entry.name.endsWith('.vue')) out.push(full)
  }
  return out
}

function isBindDirective(prop: AstProp, argName: string): boolean {
  return prop.type === 7 && prop.name === 'bind' && prop.arg?.type === 4 && prop.arg.content === argName
}

function isStaticallyNonRetryable(props: AstProp[]): boolean {
  return props.some(prop =>
    isBindDirective(prop, 'retryable') && prop.exp?.type === 4 && prop.exp.content?.trim() === 'false'
  )
}

function hasPendingBinding(props: AstProp[]): boolean {
  return props.some(prop => isBindDirective(prop, 'pending'))
}

function findLoadErrorStates(file: string): { total: number, missingPending: number[] } {
  const { descriptor } = parse(fs.readFileSync(file, 'utf8'), { filename: file })
  const ast = descriptor.template?.ast as AstNode | undefined
  if (!ast) return { total: 0, missingPending: [] }

  let total = 0
  const missingPending: number[] = []

  const visit = (node: AstNode) => {
    if (node.type === 1 && (node.tag === 'LoadErrorState' || node.tag === 'load-error-state')) {
      total += 1
      const props = node.props ?? []
      if (!isStaticallyNonRetryable(props) && !hasPendingBinding(props)) {
        missingPending.push(node.loc?.start?.line ?? 0)
      }
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) visit(child)
    }
  }

  visit(ast)
  return { total, missingPending }
}

describe('LoadErrorState :pending binding coverage', () => {
  const files = collectVueFiles('app')

  it('finds LoadErrorState usages across app/', () => {
    const total = files.reduce((sum, file) => sum + findLoadErrorStates(file).total, 0)
    expect(total).toBeGreaterThan(100)
  })

  it('binds :pending on every retryable <LoadErrorState> in app/', () => {
    const violations: string[] = []
    for (const file of files) {
      const normalized = file.split(path.sep).join('/')
      const { missingPending } = findLoadErrorStates(file)
      for (const line of missingPending) {
        violations.push(`${normalized}:${line}`)
      }
    }
    expect(violations).toEqual([])
  })
})
