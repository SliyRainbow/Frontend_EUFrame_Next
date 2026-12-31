import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { transformSync } from 'esbuild'
import * as Vue from 'vue'
import * as serverRenderer from 'vue/server-renderer'
import { parse, compileScript, compileTemplate } from 'vue/compiler-sfc'
import RichTextContent from '../../../app/components/shared/RichTextContent.vue'

const filename = resolve(process.cwd(), 'app/components/shared/RichTextContent.vue')
const { descriptor } = parse(readFileSync(filename, 'utf8'), { filename })
const id = 'rich-text-hydration'
const script = compileScript(descriptor, { id })

/** 分别编译服务端与客户端模板，覆盖真实水合时的属性透传和节点结构。 */
function compiledComponent(isProd: boolean, ssr: boolean) {
  const compiled = compileTemplate({
    source: descriptor.template!.content, filename, id, ssr, ssrCssVars: [], isProd,
    compilerOptions: { bindingMetadata: script.bindings, comments: !isProd }
  })
  if (compiled.errors.length) throw new Error(compiled.errors.map(String).join('\n'))
  const code = transformSync(compiled.code, { format: 'cjs', platform: 'node' }).code
  const module = { exports: {} as Pick<Vue.ComponentOptions, 'render' | 'ssrRender'> }
  const modules: Record<string, unknown> = { 'vue': Vue, 'vue/server-renderer': serverRenderer }
  new Function('require', 'module', 'exports', code)((name: string) => {
    if (!Object.hasOwn(modules, name)) throw new Error(`Unexpected SSR import: ${name}`)
    return modules[name]
  }, module, module.exports)
  return { ...RichTextContent, ...module.exports }
}

const cases = [
  { name: 'comment', html: '<p>评论内容</p>', variant: 'comment', plain: false, rootClass: 'comment-rich' },
  { name: 'reading', html: '<p>正文内容</p>', variant: 'reading', plain: false, rootClass: 'article-rich-text--reading' },
  { name: 'default', html: '<p>商品描述</p>', variant: 'default', plain: false, rootClass: 'article-rich-text' },
  { name: 'plain', html: '<p>纯文本预览</p>', variant: 'default', plain: true, rootClass: 'whitespace-pre-line' },
  { name: 'empty', html: '', variant: 'default', plain: false, rootClass: null }
] as const

describe.each([false, true])('RichTextContent SSR attributes (production: %s)', (isProd) => {
  const server = compiledComponent(isProd, true)
  const clientComponent = compiledComponent(isProd, false)
  it.each(cases)('hydrates $name with the caller attributes intact', async ({ html, variant, plain, rootClass }) => {
    const props = { html, variant, plain, 'id': 'rich-root', 'data-testid': 'caller-rich-text', 'class': 'mt-1 text-sm caller-style', 'aria-label': '内容' }
    const rendered = await serverRenderer.renderToString(Vue.createSSRApp(server, props))
    const container = document.createElement('div')
    container.innerHTML = rendered
    document.body.append(container)
    const client = Vue.createSSRApp(clientComponent, props)
    const warnings = vi.fn()
    client.config.warnHandler = warnings
    let mounted = false
    try {
      const root = container.querySelector('#rich-root')
      expect(root).not.toBeNull()
      expect(root!.getAttribute('data-testid')).toBe('caller-rich-text')
      expect(root!.getAttribute('aria-label')).toBe('内容')
      expect(root!.classList.contains('caller-style')).toBe(true)
      expect(root!.classList.contains('mt-1')).toBe(true)
      expect(root!.classList.contains('text-sm')).toBe(true)
      if (rootClass) expect(root!.classList.contains(rootClass)).toBe(true)
      client.mount(container)
      mounted = true
      await Vue.nextTick()
      expect(warnings).not.toHaveBeenCalled()
      expect(container.querySelector('#rich-root')).toBe(root)
      expect(root!.getAttribute('data-testid')).toBe('caller-rich-text')
    } finally {
      if (mounted) client.unmount()
      container.remove()
    }
  })
})
