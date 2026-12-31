/**
 * Rich-text display sanitizer shared by browser rendering and SSR.
 * Parsing and serialization are runtime-independent so hydration sees the same HTML.
 */
import { parseDocument } from 'htmlparser2'
import { isHiddenContentRule, isQuoteTone } from '../model/richTextBlocks'
import { smileyFromUrl, splitSmileyText } from '../../../utils/smilies'

const ALLOWED_TAGS = new Set([
  'p', 'br', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'del',
  'ul', 'ol', 'li', 'blockquote', 'code', 'pre',
  'a', 'img', 'span', 'hr', 'div', 'sup', 'sub', 'details', 'summary'
])
const DROP_CONTENT_TAGS = new Set(['script', 'iframe', 'object', 'style'])
const VOID_TAGS = new Set(['br', 'hr', 'img'])
const SAFE_HREF_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])
const SAFE_IMAGE_PROTOCOLS = new Set(['http:', 'https:'])
/**
 * Same-origin image paths served by our own backend: media assets only — every upload, avatars and reply
 * images included, becomes one. Bundled smilies require an exact catalog match. Other images must be absolute http(s), so a bare `/…` path cannot
 * smuggle in a route we do not control.
 */
const INTERNAL_MEDIA_PATH = /^\/api\/v1\/media\/[0-9]+\/content$/
const IMAGE_DIMENSION = /^[0-9]{1,5}$/
const LINK_REL = 'noopener noreferrer nofollow ugc'
/** @ 提及标记：后端净化后 data-mention 必为纯数字用户 id。 */
const MENTION_ID = /^[0-9]{1,19}$/
/** Deeper containers are unwrapped; their text and descendants still pass through the sanitizer. */
const MAX_RENDER_DEPTH = 128

type Attributes = Record<string, string>
type RichTextNode = ReturnType<typeof parseDocument>['children'][number]
type RichTextElement = RichTextNode & {
  name: string
  attribs: Attributes
  children: RichTextNode[]
}

function sanitizeHtml(html: string, options: RichTextSanitizerOptions): string {
  const document = parseDocument(html, {
    decodeEntities: true,
    lowerCaseAttributeNames: true,
    lowerCaseTags: true,
    recognizeSelfClosing: true
  })
  return serializeNodes(document.children, false, options)
}

interface TraversalFrame {
  nodes: RichTextNode[]
  next: number
  closing: string
  depth: number
  literal: boolean
}

/** Visit each node once without recursive calls or rebuilding every ancestor's body. */
function serializeNodes(nodes: RichTextNode[], plainText: boolean, options: RichTextSanitizerOptions = {}): string {
  const output: string[] = []
  const stack: TraversalFrame[] = [{ nodes, next: 0, closing: '', depth: 0, literal: false }]
  while (stack.length) {
    const frame = stack[stack.length - 1]!
    const node = frame.nodes[frame.next++]
    if (!node) {
      if (frame.closing) output.push(frame.closing)
      stack.pop()
      continue
    }
    if (node.type === 'text') {
      output.push(plainText ? node.data : options.renderSmilies && !frame.literal ? serializeSmileyText(node.data) : escapeHtmlText(node.data))
      continue
    }
    if (node.type !== 'tag' && node.type !== 'script') continue
    const element = node as RichTextElement
    const tag = element.name.toLowerCase()
    if (DROP_CONTENT_TAGS.has(tag)) continue
    if (plainText && ('data-hide' in element.attribs || 'data-hide-locked' in element.attribs || 'data-spoiler' in element.attribs)) continue
    if ('data-hide-locked' in element.attribs) {
      const rawRule = element.attribs['data-hide-locked'] ?? ''
      const known = options.hiddenLabels ? Object.hasOwn(options.hiddenLabels, rawRule) : isHiddenContentRule(rawRule)
      const rule = known ? rawRule : 'restricted'
      const label = options.hiddenLabels?.[rule] ?? options.hiddenLabels?.restricted ?? 'Restricted content'
      output.push(`<div data-hide-locked="${escapeHtmlAttribute(rule)}" role="note">${escapeHtmlText(label)}</div>`)
      continue
    }

    let closing = ''
    if (!plainText && ALLOWED_TAGS.has(tag)) {
      if (tag === 'img') {
        output.push(serializeImage(element))
        continue
      }
      if (VOID_TAGS.has(tag)) {
        output.push(`<${tag}>`)
        continue
      }
      const wrapper = frame.depth < MAX_RENDER_DEPTH ? elementWrapper(element, options) : null
      if (wrapper) {
        output.push(`<${wrapper.tag}${serializeAttributes(wrapper.attributes)}>`)
        closing = `</${wrapper.tag}>`
      }
    }
    if (plainText && ['p', 'br', 'hr', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'details', 'summary'].includes(tag)) {
      output.push(' ')
      closing = ' '
    }
    stack.push({ nodes: element.children, next: 0, closing, depth: frame.depth + (closing ? 1 : 0),
      literal: frame.literal || tag === 'pre' || tag === 'code' })
  }
  return output.join('')
}

/** 表情只在正文文本节点中展开；代码、链接地址与属性不会作为表情输入。 */
function serializeSmileyText(text: string): string {
  return splitSmileyText(text).map(segment => segment.type === 'smiley'
    ? `<img${serializeAttributes({ 'src': segment.url!, 'data-smiley': segment.category!, 'alt': segment.text, 'referrerpolicy': 'no-referrer', 'loading': 'lazy', 'decoding': 'async' })}>`
    : escapeHtmlText(segment.text)).join('')
}

interface ElementWrapper {
  tag: string
  attributes: Attributes
}

/** Mentions retain their internal-link contract across repeated sanitization. */
function elementWrapper(element: RichTextElement, options: RichTextSanitizerOptions = {}): ElementWrapper | null {
  const tag = element.name.toLowerCase()
  if (tag === 'div') {
    if ('data-details-body' in element.attribs) return { tag, attributes: { 'data-details-body': '' } }
    const hideRule = element.attribs['data-hide'] ?? ''
    if (options.revealHiddenRules && (isHiddenContentRule(hideRule) || Object.hasOwn(options.hiddenRuleLabels ?? {}, hideRule))) {
      const label = options.hiddenRuleLabels?.[hideRule] ?? hideRule
      return { tag, attributes: { 'data-hide': hideRule, 'data-hide-label': label } }
    }
    return null
  }
  if (tag === 'span' && 'data-spoiler' in element.attribs) return { tag, attributes: { 'data-spoiler': '', 'tabindex': '0', 'role': 'button', 'aria-expanded': 'false' } }
  if (tag === 'blockquote') {
    const tone = element.attribs['data-tone'] ?? ''
    return { tag, attributes: isQuoteTone(tone) ? { 'data-tone': tone } : {} }
  }
  if (tag === 'a' || tag === 'span') {
    const mentionId = element.attribs['data-mention'] ?? ''
    if (MENTION_ID.test(mentionId)) {
      return {
        tag: 'a',
        attributes: { 'href': `/user/${mentionId}`, 'class': 'rich-text-mention', 'data-mention': mentionId }
      }
    }
  }
  if (tag !== 'a') return { tag, attributes: {} }

  const href = sanitizeHref(element.attribs.href ?? '')
  if (!href) return null
  const attributes: Attributes = {
    href,
    rel: LINK_REL,
    target: '_blank'
  }
  const title = element.attribs.title
  if (title) attributes.title = title
  return { tag: 'a', attributes }
}

function serializeImage(element: RichTextElement): string {
  const src = sanitizeImageSrc(element.attribs.src ?? '')
  const alt = element.attribs.alt ?? ''
  if (!src) return escapeHtmlText(alt)

  const attributes: Attributes = { src }
  const smiley = smileyFromUrl(src)
  if (smiley) attributes['data-smiley'] = smiley.category
  if (alt) attributes.alt = alt
  if (element.attribs.title) attributes.title = element.attribs.title

  const width = sanitizeImageDimension(element.attribs.width)
  const height = sanitizeImageDimension(element.attribs.height)
  if (width) attributes.width = width
  if (height) attributes.height = height
  attributes.referrerpolicy = 'no-referrer'
  attributes.loading = 'lazy'
  attributes.decoding = 'async'
  return `<img${serializeAttributes(attributes)}>`
}

function serializeAttributes(attributes: Attributes): string {
  return Object.entries(attributes)
    .map(([name, value]) => ` ${name}="${escapeHtmlAttribute(value)}"`)
    .join('')
}

function escapeHtmlText(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('\u00a0', '&nbsp;')
}

function escapeHtmlAttribute(value: string): string {
  return escapeHtmlText(value).replaceAll('"', '&quot;')
}

function sanitizeHref(raw: string): string {
  const value = normalizeUrl(raw)
  if (!value) return ''
  if (value.startsWith('/')) return value.startsWith('//') ? '' : value
  return hasAllowedProtocol(value, SAFE_HREF_PROTOCOLS) ? value : ''
}

function sanitizeImageSrc(raw: string): string {
  const value = normalizeUrl(raw)
  if (!value) return ''
  if (smileyFromUrl(value)) return value
  if (INTERNAL_MEDIA_PATH.test(value)) return value
  if (value.startsWith('/') || !hasAllowedProtocol(value, SAFE_IMAGE_PROTOCOLS)) return ''

  try {
    const path = new URL(value).pathname.toLowerCase()
    if (path.endsWith('.svg') || path.endsWith('.svgz')) return ''
  } catch {
    return ''
  }
  return value
}

function hasAllowedProtocol(value: string, protocols: Set<string>): boolean {
  try {
    const url = new URL(value)
    const protocol = url.protocol.toLowerCase()
    if (!protocols.has(protocol)) return false
    if (protocol === 'http:' || protocol === 'https:') {
      if (!/^https?:\/\//i.test(value) || !url.hostname) return false
    }
    return true
  } catch {
    return false
  }
}

function normalizeUrl(raw: string): string {
  const value = raw.trim()
  if (!value || /[\u0000-\u0020\u007f\\]/.test(value)) return ''
  return value
}

function sanitizeImageDimension(raw: string | undefined): string {
  if (!raw || !IMAGE_DIMENSION.test(raw)) return ''
  const value = Number(raw)
  return value >= 1 && value <= 10_000 ? String(value) : ''
}

function toPlainText(html: string): string {
  const document = parseDocument(html, { decodeEntities: true })
  return serializeNodes(document.children, true).replace(/\s+/gu, ' ').trim()
}

export interface RichTextSanitizerOptions {
  /** Return readable text for metadata and previews instead of renderable HTML. */
  asPlainText?: boolean
  /** Expand catalogued smilies in visible text; code and preformatted text stay literal. */
  renderSmilies?: boolean
  hiddenLabels?: Record<string, string>
  /** Preserve unlocked [data-hide] containers with visible rule badges during moderation review. */
  revealHiddenRules?: boolean
  hiddenRuleLabels?: Record<string, string>
}

export function sanitizeRichText(raw: string | null | undefined, options: RichTextSanitizerOptions = {}): string {
  if (!raw) return ''
  const html = String(raw)
  return options.asPlainText ? toPlainText(html) : sanitizeHtml(html, options)
}

export function richTextToPlainText(raw: string | null | undefined): string {
  return sanitizeRichText(raw, { asPlainText: true })
}
