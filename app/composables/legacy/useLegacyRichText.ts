/**
 * ⚠️ DEPRECATED / TRANSITIONAL — WordPress 迁移期的 HTML 兼容层。
 *
 * 背景：
 *   旧站点（WordPress + Bilibili 采集脚本）把简介里的富文本以"包含 Vue scoped attrs
 *   (data-v-xxx)、被字面化的换行 'rn'、采集自 B 站的 jump-link 锚点等"的 HTML 串
 *   存进了 tb_resource.summary / content。这部分老数据已经迁到了我们的 PostgreSQL
 *   里，无法回退。
 *
 * 长期方案（投稿系统上线时）：
 *   切换到 Tiptap + 结构化 JSON 存储（content_json jsonb），编辑器输出节点树，
 *   渲染器按节点类型出 HTML / 纯文本 / 移动端原生视图。届时本模块整体废弃。
 *
 * 当前模块定位：
 *   - 单一职责：把"脏 HTML 字符串"清洗为"语义白名单 HTML 字符串"。
 *   - 不写任何 DOM 操作 / 不依赖 Vue / 不依赖 nuxt 运行时——纯函数，方便迁移到 SSR
 *     上下文或者后端清洗 hook。
 *   - 不要在内容区组件里直接调用，要走 LegacyRichText.vue 包装层；这样未来切 JSON
 *     时只动包装组件，调用方一行不改。
 *
 * 安全策略：
 *   - 白名单标签（strong/em/a/ul/li 等语义标签），其它一律剥成纯文本。
 *   - 白名单属性：仅 <a> 的 href / title / target / rel，且 href 走 SAFE_PROTOCOLS。
 *   - 默认给所有 <a> 强制补 target="_blank" rel="noopener noreferrer nofollow ugc"，
 *     防止外链劫持 referrer / opener、防 SEO 污染（UGC 内链一律加 nofollow）。
 *   - 全部裸 'javascript:' / 'data:' / 'vbscript:' 协议直接丢弃。
 *
 * 已知不处理的脏点（故意留给未来 Tiptap 转换时一次解决）：
 *   - 嵌套到不合理深度的 span（B 站 reply-content-container 里可能套到 4 层）。
 *   - 残留的样式 inline `style=""`（已被白名单剥掉，但视觉降级，比如丢了颜色）。
 *
 * @module legacy/useLegacyRichText
 */

/** 白名单标签——保留语义、剥视觉。投稿系统切 Tiptap 后此列表整体废弃。 */
const ALLOWED_TAGS = new Set([
  'a', 'p', 'br',
  'strong', 'b', 'em', 'i', 'u', 's',
  'span',
  'ul', 'ol', 'li',
  'blockquote', 'code', 'pre',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6'
])

/** <a> 允许保留的属性。其它属性（包括 data-v-* / class / style）全部剥掉。 */
const ALLOWED_ANCHOR_ATTRS = new Set(['href', 'title'])

/** 链接协议白名单。其它（含 javascript: / data: / vbscript:）丢弃整个 href。 */
const SAFE_HREF_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])

/**
 * 把 'rn' / '\\r\\n' / '\\n\\n' 这类字面换行还原为 <br><br>。
 * 来源：B 站采集脚本把 `\r\n` 直接 toString 成了 'rn' 字面字符。
 * 注意：必须在 sanitize *之前* 做，否则 'rn' 仍是文本节点，sanitize 不会动它。
 *
 * lookbehind/lookahead 限制成 `\w`（ASCII 字母数字下划线）：
 *   - 拒绝 'turn' 'urn:foo' 'corn' 这类英文单词内的 rn 误伤
 *   - 接受 '</strong>rnrn<strong>' 这种"标签后紧跟 rn"以及中文 / 标点环境
 */
function normalizeLineBreaks(html: string): string {
  return html
    .replace(/\r\n/g, '\n')
    .replace(/(?<!\w)rnrn(?!\w)/g, '<br><br>')
    .replace(/(?<!\w)rn(?!\w)/g, '<br>')
    .replace(/\n{2,}/g, '<br><br>')
    .replace(/\n/g, '<br>')
}

/**
 * 用浏览器 / SSR DOM Parser 把 HTML 串解析成节点树，逐节点白名单过滤后再序列化。
 * SSR 场景：Nuxt 默认在 server 上有 happy-dom（来自 nuxt 测试栈）或 jsdom 兜底；
 * 但**生产 SSR 时 globalThis.DOMParser 不一定存在**，所以本函数只在浏览器上下文调用，
 * SSR 期由 LegacyRichText 组件用 ClientOnly 包住。
 */
function sanitizeDom(html: string): string {
  if (typeof DOMParser === 'undefined') {
    // SSR / 无 DOM 环境：直接走 fallback——剥所有标签返回纯文本，避免把脏 HTML 漏出去。
    return stripTags(html)
  }
  const doc = new DOMParser().parseFromString(`<div id="root">${html}</div>`, 'text/html')
  const root = doc.getElementById('root')
  if (!root) return ''
  walkAndClean(root)
  return root.innerHTML
}

/** 递归清洗：不在白名单的标签整体替换为其 textContent，白名单标签只保留允许的属性。 */
function walkAndClean(node: Element): void {
  // 倒序遍历——清洗过程中会替换 / 删除子节点，正序索引会错位
  const children = Array.from(node.children)
  for (const child of children) {
    walkAndClean(child)
    const tag = child.tagName.toLowerCase()
    if (!ALLOWED_TAGS.has(tag)) {
      // 标签不在白名单：用 textContent 替换整个元素（保留可读文字、丢视觉 / 行为）
      child.replaceWith(child.ownerDocument.createTextNode(child.textContent ?? ''))
      continue
    }
    cleanAttributes(child, tag)
  }
}

function cleanAttributes(el: Element, tag: string): void {
  const attrs = Array.from(el.attributes)
  if (tag === 'a') {
    let href = ''
    let title = ''
    for (const attr of attrs) {
      const name = attr.name.toLowerCase()
      if (name === 'href') href = attr.value
      else if (name === 'title') title = attr.value
      el.removeAttribute(attr.name)
    }
    const safeHref = sanitizeHref(href)
    if (safeHref) {
      el.setAttribute('href', safeHref)
      // 外链强制 noopener / noreferrer / nofollow / ugc——防 referrer 泄漏 + SEO 污染
      el.setAttribute('target', '_blank')
      el.setAttribute('rel', 'noopener noreferrer nofollow ugc')
    } else {
      // href 不安全：把 <a> 替换为 <span>，保留可读文字但去掉点击行为
      const span = el.ownerDocument.createElement('span')
      span.textContent = el.textContent ?? ''
      el.replaceWith(span)
      return
    }
    if (title) el.setAttribute('title', title)
    return
  }
  // 非 <a>：把所有属性剥光（包括 data-v-* / class / style / id），只保留语义标签本体
  for (const attr of attrs) {
    if (!ALLOWED_ANCHOR_ATTRS.has(attr.name.toLowerCase())) {
      el.removeAttribute(attr.name)
    }
  }
}

function sanitizeHref(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  // 协议相对：// 开头视为 https。**必须排在 startsWith('/') 之前**，
  // 否则 //host 会被误判为站内相对路径放行。
  if (trimmed.startsWith('//')) return `https:${trimmed}`
  // 站内相对路径直接放行
  if (trimmed.startsWith('/')) return trimmed
  try {
    const url = new URL(trimmed)
    if (SAFE_HREF_PROTOCOLS.has(url.protocol)) return url.toString()
  } catch {
    // 不是合法 URL——可能是 'javascript:foo' 也可能是纯文本，统一丢
  }
  return ''
}

/** SSR 兜底：剥光所有标签，仅保留可读文字。 */
function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim()
}

// ============== Public API ==============

export interface LegacyRichTextOptions {
  /**
   * SSR / 极简渲染场景：跳过白名单 DOM 清洗，直接剥掉所有标签返回纯文本。
   * 用于 OG description、SEO meta、移动端纯文本兜底等不能 v-html 的地方。
   */
  asPlainText?: boolean
}

/**
 * 把"WordPress / Bilibili 迁移过来的脏 HTML"转换为可安全 v-html 渲染的字符串。
 *
 * @example
 *   const safe = renderLegacyRichText(resource.description)
 *   <div v-html="safe" />
 */
export function renderLegacyRichText(raw: string | null | undefined, options: LegacyRichTextOptions = {}): string {
  if (!raw) return ''
  const html = normalizeLineBreaks(String(raw))
  if (options.asPlainText) return stripTags(html)
  return sanitizeDom(html)
}

/**
 * 把脏 HTML 转纯文本——给 SEO description、列表预览等需要无标签的场景。
 * 实际只是 renderLegacyRichText(raw, { asPlainText: true }) 的快捷入口。
 */
export function toLegacyPlainText(raw: string | null | undefined): string {
  return renderLegacyRichText(raw, { asPlainText: true })
}
