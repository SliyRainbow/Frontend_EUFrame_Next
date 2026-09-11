import { parse } from '@vue/compiler-sfc'
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * 页面/布局组件必须是单根节点。
 *
 * 多根（Fragment）会让 <Transition> 拿不到可动画的元素：out-in 模式下 leave 钩子收到的是
 * 注释锚点，done() 永远不会被调用，旧页面卸载后新页面再也挂不上来——表现为"返回列表页一片空白"，
 * 且 onEnter 不触发，滚动位置也不会归零/还原。Nuxt 会在 dev 控制台报 NUXT_E4004，但 CI 里没人看。
 *
 * 典型踩法：在页面根上并排放一个 <ReportDialog> / <Teleport> 这类"反正会传送走"的浮层组件。
 * 它们确实不在原地渲染，但依然让模板变成多根。放进根元素里面即可。
 */
const ROOTS = ['app/pages', 'app/layouts']

function collectVueFiles(dir: string, out: string[] = []) {
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) collectVueFiles(full, out)
    else if (entry.name.endsWith('.vue')) out.push(full)
  }
  return out
}

function rootNodeCount(file: string) {
  const { descriptor } = parse(fs.readFileSync(file, 'utf8'), { filename: file })
  if (!descriptor.template) return 1
  return descriptor.template.ast.children.filter((node) => {
    // 忽略纯空白文本（type 2）与注释（type 3）——它们不会让模板变成 Fragment
    if (node.type === 3 || (node.type === 2 && !node.content.trim())) return false
    // v-else / v-else-if 分支和它的 v-if 编译成同一个 block，算一个根
    if (node.type !== 1) return true
    return !node.props.some(prop => prop.type === 7 && (prop.name === 'else' || prop.name === 'else-if'))
  }).length
}

describe('page and layout components', () => {
  const files = ROOTS.flatMap(dir => collectVueFiles(dir))

  it('finds the pages and layouts to check', () => {
    expect(files.length).toBeGreaterThan(20)
  })

  it.each(files.map(file => [file.split(path.sep).join('/')] as const))(
    '%s has a single root node',
    (file) => {
      expect(rootNodeCount(file)).toBe(1)
    }
  )
})
