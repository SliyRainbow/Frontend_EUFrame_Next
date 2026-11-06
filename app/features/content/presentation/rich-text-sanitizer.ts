/**
 * Rich-text display sanitizer shared by browser rendering and SSR.
 * Parsing and serialization are runtime-independent so hydration sees the same HTML.
 */
import { parseDocument } from 'htmlparser2'

const ALLOWED_TAGS = new Set([
  'p', 'br', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'strong', 'b', 'em', 'i', 'u', 's', 'strike',
  'ul', 'ol', 'li', 'blockquote', 'code', 'pre',
  'a', 'img', 'span', 'hr'
])
const DROP_CONTENT_TAGS = new Set(['script', 'iframe', 'object', 'style'])
const VOID_TAGS = new Set(['br', 'hr', 'img'])
const SAFE_HREF_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])
const SAFE_IMAGE_PROTOCOLS = new Set(['http:', 'https:'])
/**
 * Same-origin image paths served by our own backend: media assets only — every upload, avatars and reply
 * images included, becomes one. Everything else must be absolute http(s), so a bare `/…` path cannot
 * smuggle in a route we do not control.
 */
const INTERNAL_MEDIA_PATH = /^\/api\/content\/media-assets\/[0-9]+\/content$/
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

/** Convert source newlines consistently before parsing, preserving the established display contract. */
function normalizeLineBreaks(html: string): string {
  return html
    .replace(/\r\n/g, '\n')
    .replace(/\n{2,}/g, '<br><br>')
    .replace(/\n/g, '<br>')
}

function sanitizeHtml(html: string): string {
  const document = parseDocument(html, {
    decodeEntities: true,
    lowerCaseAttributeNames: true,
    lowerCaseTags: true,
    recognizeSelfClosing: true
  })
  return serializeNodes(document.children, false)
}

interface TraversalFrame {
  nodes: RichTextNode[]
  next: number
  closing: string
  depth: number
}

/** Visit each node once without recursive calls or rebuilding every ancestor's body. */
function serializeNodes(nodes: RichTextNode[], plainText: boolean): string {
  const output: string[] = []
  const stack: TraversalFrame[] = [{ nodes, next: 0, closing: '', depth: 0 }]
  while (stack.length) {
    const frame = stack[stack.length - 1]!
    const node = frame.nodes[frame.next++]
    if (!node) {
      if (frame.closing) output.push(frame.closing)
      stack.pop()
      continue
    }
    if (node.type === 'text') {
      output.push(plainText ? node.data : escapeHtmlText(node.data))
      continue
    }
    if (node.type !== 'tag' && node.type !== 'script') continue
    const element = node as RichTextElement
    const tag = element.name.toLowerCase()
    if (DROP_CONTENT_TAGS.has(tag)) continue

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
      const wrapper = frame.depth < MAX_RENDER_DEPTH ? elementWrapper(element) : null
      if (wrapper) {
        output.push(`<${wrapper.tag}${serializeAttributes(wrapper.attributes)}>`)
        closing = `</${wrapper.tag}>`
      }
    }
    stack.push({ nodes: element.children, next: 0, closing, depth: frame.depth + (closing ? 1 : 0) })
  }
  return output.join('')
}

interface ElementWrapper {
  tag: string
  attributes: Attributes
}

/** Mentions retain their internal-link contract across repeated sanitization. */
function elementWrapper(element: RichTextElement): ElementWrapper | null {
  const tag = element.name.toLowerCase()
  if (tag === 'a' || tag === 'span') {
    const mentionId = element.attribs['data-mention'] ?? ''
    if (MENTION_ID.test(mentionId)) {
      return {
        tag: 'a',
        attributes: { href: `/user/${mentionId}`, class: 'rich-text-mention', 'data-mention': mentionId }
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
  return serializeNodes(document.children, true).trim()
}

export interface RichTextSanitizerOptions {
  /** Return readable text for metadata and previews instead of renderable HTML. */
  asPlainText?: boolean
}

export function sanitizeRichText(raw: string | null | undefined, options: RichTextSanitizerOptions = {}): string {
  if (!raw) return ''
  const html = normalizeLineBreaks(String(raw))
  return options.asPlainText ? toPlainText(html) : sanitizeHtml(html)
}

export function richTextToPlainText(raw: string | null | undefined): string {
  return sanitizeRichText(raw, { asPlainText: true })
}
