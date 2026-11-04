/**
 * `<component :is>` 只能传组件本身，不能传名字字符串。
 *
 * 本应用没有 components.plugin.mjs——没有任何组件是全局注册的，NuxtLink 之类
 * 一律靠模板转换逐文件自动导入，而转换器只认 `<NuxtLink>` 这种标签写法，
 * 看不懂表达式里的字符串。于是 `:is="x ? 'NuxtLink' : 'div'"` 会让
 * resolveDynamicComponent 解析失败，Vue 按未知元素渲染出 `<NuxtLink to="...">`：
 * 有文字、没 href、点了毫无反应。
 *
 * 这个坑不报错、不警告，组件单测里给 NuxtLink 挂个 stub 还会把它完全盖住——
 * 靠 review 拦不住，所以在这里扫一遍源码。三处曾经都踩了这个坑
 * （账户统计卡、相关推荐卡、个人主页评论栏目）。
 *
 * 判定依据：原生 HTML 标签一律小写，所以 `:is` 表达式里出现首字母大写的
 * 字符串字面量就是在按名字找组件。
 *
 * 正确写法是写成真实标签：内容少就 `v-if`/`v-else` 分两支（统计卡），
 * 内容多就用覆盖式链接（推荐卡、个人主页评论，`relative` 容器里放
 * `<NuxtLink class="absolute inset-0">`），避免把卡片内容复制一遍。
 *
 * 另一条路——`import { NuxtLink } from '#components'` 后传组件本身——在本项目
 * 走不通：SFC 里这么写，`npm run typecheck` 冷启动也稳定报 TS2307，
 * 而同一行写在 `.ts` 里、或对 app 项目单独跑 `vue-tsc -p`/`-b` 又都是干净的。
 * 试过往 `prepare:types` 钩子补 include、换非点开头的 buildDir，都没修好；
 * 根因未定位。真实标签本来就是 Vue/Nuxt 的常规写法，不必为此折腾。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'

function vueFiles(root: string): string[] {
  return readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const path = join(root, entry.name)
    return entry.isDirectory() ? vueFiles(path) : extname(entry.name) === '.vue' ? [path] : []
  })
}

/** 抓 :is / v-bind:is 的绑定表达式（双引号包裹，内部字符串字面量用单引号） */
const IS_BINDING = /(?::|v-bind:)is="([^"]*)"/gu
const PASCAL_LITERAL = /'([A-Z][A-Za-z0-9]*)'/u

/**
 * 先剥注释再扫——解释这条规则的注释本身就会写出那个错误写法，不剥的话自己抓自己。
 * 行注释只剥整行的，免得把 https:// 的后半截也吃掉，连带藏掉同一行里真正的 :is。
 */
function withoutComments(source: string): string {
  return source
    .replace(/<!--[\s\S]*?-->/gu, '')
    .replace(/\/\*[\s\S]*?\*\//gu, '')
    .replace(/^[^\S\n]*\/\/.*$/gmu, '')
}

describe('动态组件契约', () => {
  it('没有任何 :is 绑定在用组件名字符串', () => {
    const projectRoot = resolve(process.cwd())
    const violations: string[] = []

    for (const file of vueFiles(resolve(projectRoot, 'app'))) {
      const source = withoutComments(readFileSync(file, 'utf8'))
      for (const [, expression] of source.matchAll(IS_BINDING)) {
        const named = expression?.match(PASCAL_LITERAL)
        if (named) violations.push(`${relative(projectRoot, file)}: :is="${expression}"`)
      }
    }

    expect(violations).toEqual([])
  })
})
