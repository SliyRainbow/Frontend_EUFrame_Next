/**
 * 文章富文本的浏览器端纵深防御层。
 *
 * 后端在写入时已经通过 Jsoup 白名单清洗；这里再次限制可渲染标签、属性和 URL 协议，
 * 防止异常数据、人工导入或未来代码回归把可执行 HTML 直接交给 v-html。
 * 本模块只负责展示安全，不承担任何旧系统格式转换或数据迁移职责。
 */

/** 保留正文所需语义，样式由 ArticleRichText 统一控制。 */
const ALLOWED_TAGS = new Set([
  'a', 'img', 'p', 'br',
  'strong', 'b', 'em', 'i', 'u', 's',
  'span',
  'ul', 'ol', 'li',
  'blockquote', 'code', 'pre',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6'
])

/** <a> 允许保留的属性，其它属性（包括 class/style/data-*）全部剥掉。 */
const ALLOWED_ANCHOR_ATTRS = new Set(['href', 'title'])

/** 链接协议白名单。其它（含 javascript: / data: / vbscript:）丢弃整个 href。 */
const SAFE_HREF_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])

/** 正文图片只允许网络或站内地址；明确拒绝 data:/javascript:/blob:。 */
const SAFE_IMAGE_PROTOCOLS = new Set(['http:', 'https:'])

/** 把正文中的标准换行转换为显式段内换行。 */
function normalizeLineBreaks(html: string): string {
  return html
    .replace(/\r\n/g, '\n')
    .replace(/\n{2,}/g, '<br><br>')
    .replace(/\n/g, '<br>')
}

/**
 * 用浏览器 / SSR DOM Parser 把 HTML 串解析成节点树，逐节点白名单过滤后再序列化。
 * 生产 SSR 不保证存在 DOMParser，因此服务端退化为纯文本；客户端 hydration 后输出
 * 经白名单清洗的语义 HTML。
 */
function sanitizeDom(html: string): string {
  if (typeof DOMParser === 'undefined') {
    // SSR / 无 DOM 环境：剥除全部标签，避免未经验证的 HTML 进入响应。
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
  if (tag === 'img') {
    const src = el.getAttribute('src') ?? ''
    const alt = el.getAttribute('alt') ?? ''
    const title = el.getAttribute('title') ?? ''
    const width = sanitizeImageDimension(el.getAttribute('width'))
    const height = sanitizeImageDimension(el.getAttribute('height'))
    const loading = el.getAttribute('loading') === 'eager' ? 'eager' : 'lazy'
    for (const attr of attrs) el.removeAttribute(attr.name)

    const safeSrc = sanitizeImageSrc(src)
    if (!safeSrc) {
      el.replaceWith(el.ownerDocument.createTextNode(alt))
      return
    }
    el.setAttribute('src', safeSrc)
    el.setAttribute('alt', alt)
    if (title) el.setAttribute('title', title)
    if (width) el.setAttribute('width', width)
    if (height) el.setAttribute('height', height)
    el.setAttribute('loading', loading)
    el.setAttribute('decoding', 'async')
    el.setAttribute('referrerpolicy', 'no-referrer')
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

function sanitizeImageSrc(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('//')) return `https:${trimmed}`
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed
  try {
    const url = new URL(trimmed)
    if (SAFE_IMAGE_PROTOCOLS.has(url.protocol)) return url.toString()
  } catch {
    // 非法、无协议或可执行 URL 一律丢弃。
  }
  return ''
}

function sanitizeImageDimension(raw: string | null): string {
  if (!raw || !/^\d{1,5}$/.test(raw)) return ''
  const value = Number(raw)
  return value > 0 && value <= 10000 ? String(value) : ''
}

/** SSR 兜底：剥光所有标签，仅保留可读文字。 */
function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim()
}

// ============== Public API ==============

export interface RichTextSanitizerOptions {
  /**
   * SSR / 极简渲染场景：跳过白名单 DOM 清洗，直接剥掉所有标签返回纯文本。
   * 用于 OG description、SEO meta、移动端纯文本兜底等不能 v-html 的地方。
   */
  asPlainText?: boolean
}

/**
 * 把文章 HTML 转换为可安全交给 v-html 渲染的字符串。
 *
 * @example
 *   const safe = sanitizeRichText(article.bodyHtml)
 *   <div v-html="safe" />
 */
export function sanitizeRichText(raw: string | null | undefined, options: RichTextSanitizerOptions = {}): string {
  if (!raw) return ''
  const html = normalizeLineBreaks(String(raw))
  if (options.asPlainText) return stripTags(html)
  return sanitizeDom(html)
}

/**
 * 把文章 HTML 转为纯文本，供 SEO description 和列表预览使用。
 * 实际只是 sanitizeRichText(raw, { asPlainText: true }) 的快捷入口。
 */
export function richTextToPlainText(raw: string | null | undefined): string {
  return sanitizeRichText(raw, { asPlainText: true })
}
