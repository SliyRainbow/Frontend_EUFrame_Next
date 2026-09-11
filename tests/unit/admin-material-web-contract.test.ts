import { readdirSync, readFileSync } from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'

function vueFiles(root: string): string[] {
  return readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const path = join(root, entry.name)
    return entry.isDirectory() ? vueFiles(path) : extname(entry.name) === '.vue' ? [path] : []
  })
}

describe('管理端 Material Web 组件契约', () => {
  it('不引入可见的原生表单控件或自制 MD 控件', () => {
    const projectRoot = resolve(process.cwd())
    const files = [
      ...vueFiles(resolve(projectRoot, 'app/pages/admin')),
      ...vueFiles(resolve(projectRoot, 'app/components/admin'))
    ]
    const violations: string[] = []

    for (const file of files) {
      const source = readFileSync(file, 'utf8')
      const withoutHiddenFileInput = source.replace(/<input\b[^>]*type=["']file["'][^>]*>/giu, '')
      for (const pattern of [/<button\b/giu, /<input\b/giu, /<select\b/giu, /<textarea\b/giu, /<UMd(?:Menu|Select)\b/gu]) {
        if (pattern.test(withoutHiddenFileInput)) violations.push(relative(projectRoot, file))
      }
    }

    expect([...new Set(violations)]).toEqual([])
  })
})
