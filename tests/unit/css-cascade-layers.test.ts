/**
 * CSS 级联层（`@layer`）全局顺序守卫测试。
 *
 * 根因背景：浏览器按文档中各层名首次出现的顺序锁定全局级联层优先级。
 * 若任意 Vue 单文件组件的 `<style>` 块早于 `main.css` 注入并直接编写 `@layer components { ... }`，
 * 会将 `components` 层提前注册到 `base` 层（Tailwind Preflight 重置）之前，导致 `.ui-action` 等原语的
 * `padding` 与按钮背景被 `base` 层覆盖。本测试确保所有使用 `@layer` 的单文件组件均显式前置声明标准层序，
 * 且不引入标准层集合之外的孤立层名。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const APP_ROOT = resolve(process.cwd(), 'app')
const CANONICAL_ORDER = '@layer theme, base, components, utilities;'
const ALLOWED_LAYERS = new Set(['properties', 'theme', 'base', 'components', 'utilities'])

function walkFiles(dir: string, extensions: Set<string>, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name)
    if (entry.isDirectory()) {
      walkFiles(fullPath, extensions, out)
    } else if (extensions.has(entry.name.slice(entry.name.lastIndexOf('.')))) {
      out.push(fullPath)
    }
  }
  return out
}

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}

describe('CSS cascade layer invariants', () => {
  it('keeps every SFC and stylesheet @layer inside the canonical layer order', () => {
    const files = walkFiles(APP_ROOT, new Set(['.vue', '.css']))
    const violations: string[] = []

    for (const file of files) {
      const rel = relative(APP_ROOT, file).replaceAll('\\', '/')
      const raw = readFileSync(file, 'utf8')
      const styleBlocks = file.endsWith('.vue')
        ? Array.from(raw.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi), match => match[1] ?? '')
        : [raw]

      for (const block of styleBlocks) {
        const clean = stripCssComments(block)
        const layerHeaders = Array.from(clean.matchAll(/@layer\s+([^{;]+)\s*([;{])/g))
        if (!layerHeaders.length) continue

        for (const match of layerHeaders) {
          const names = (match[1] ?? '').split(',').map(part => part.trim()).filter(Boolean)
          for (const name of names) {
            if (!ALLOWED_LAYERS.has(name)) {
              violations.push(`${rel}: unknown cascade layer "${name}"`)
            }
          }
        }

        if (file.endsWith('.vue') && !clean.includes(CANONICAL_ORDER)) {
          const firstIndex = clean.indexOf('@layer')
          violations.push(`${rel}: SFC <style> uses @layer (at offset ${firstIndex}) without "${CANONICAL_ORDER}"`)
        }
      }
    }

    expect(violations).toEqual([])
  })
})
