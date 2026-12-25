/**
 * URL 协议白名单工具。
 *
 */

const SAFE_PROTOCOLS = new Set(['http:', 'https:'])
const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F-\u009F]/
const DANGEROUS_SCHEME = /^(?:javascript|data|vbscript):/i
const TRUSTED_LEGACY_TENCENT_AVATAR_HOSTS = new Set([
  'thirdqq.qlogo.cn',
  'q.qlogo.cn',
  'q1.qlogo.cn',
  'q2.qlogo.cn',
  'q3.qlogo.cn',
  'q4.qlogo.cn',
  'qzapp.qlogo.cn'
])

/**
 * 把任意来源的字符串 normalize 为可安全绑定到 :src / :href / backgroundImage 的 URL。
 *
 * @param raw  来源字符串；通常是后端返回的 `profile.avatar` / `comment.imageUrl` 等
 * @param fallback  raw 不安全或为空时返回什么；默认空串（让浏览器不加载）
 */
export function safeInternalRoute(raw: string | null | undefined, fallback = ''): string {
  if (!raw) return fallback
  const trimmed = String(raw).trim()
  if (!trimmed || CONTROL_CHARACTERS.test(trimmed) || trimmed.includes('\\')) return fallback
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return fallback

  let decoded = trimmed
  for (let i = 0; i < 3; i += 1) {
    try {
      const next = decodeURIComponent(decoded)
      if (next === decoded) break
      decoded = next
    } catch {
      return fallback
    }
  }

  const decodedWithoutLeadingWhitespace = decoded.replace(/^\s+/, '')
  if (
    CONTROL_CHARACTERS.test(decoded)
    || decoded.includes('\\')
    || decoded.startsWith('//')
    || decodedWithoutLeadingWhitespace.startsWith('//')
    || DANGEROUS_SCHEME.test(decodedWithoutLeadingWhitespace.replace(/^\/+/, ''))
  ) return fallback

  return trimmed
}

export function safeUrl(raw: string | null | undefined, fallback = ''): string {
  if (!raw) return fallback
  const trimmed = String(raw).trim()
  if (!trimmed || CONTROL_CHARACTERS.test(trimmed)) return fallback

  // 协议相对：//cdn.example.com/foo —— 须校验主机合法且不含凭据或反斜杠混淆
  if (trimmed.startsWith('//')) {
    if (trimmed.startsWith('///') || trimmed.includes('\\')) return fallback
    try {
      const parsed = new URL(`https:${trimmed}`)
      if (parsed.username || parsed.password || !parsed.hostname) return fallback
      return trimmed
    } catch {
      return fallback
    }
  }

  // 站内相对路径必须是单个 / 开头，拒绝反斜杠混淆。
  if (trimmed.startsWith('/')) return safeInternalRoute(trimmed, fallback)

  // data:image/* 允许（头像裁剪 / 占位图常见），其它 data: 全拒
  if (trimmed.toLowerCase().startsWith('data:image/')) return trimmed

  // 完整 URL：解析 protocol 检查白名单
  try {
    const u = new URL(trimmed)
    if (u.username || u.password) return fallback
    if (SAFE_PROTOCOLS.has(u.protocol)) return trimmed
  } catch {
    // 解析失败 → 不是合法 URL，丢弃
  }

  return fallback
}

/**
 * 头像/图片与媒体专用 URL 清洗。
 *
 * 与 safeUrl 的通用链接契约不同：当前 CSP 的 img-src 不允许普通外部 HTTP 图片，
 * 因此这里只兼容精确命中的腾讯历史头像域名，并把它们升级为 HTTPS。其它外部 HTTP
 * 一律拒绝；HTTPS、站内相对路径、data:image/* 与 blob: 保持可用。
 */
export function safeMediaUrl(raw: string | null | undefined, options: { allowBlob?: boolean } = {}, fallback = ''): string {
  if (!raw) return fallback
  const trimmed = String(raw).trim()
  if (!trimmed || CONTROL_CHARACTERS.test(trimmed)) return fallback
  if (trimmed.startsWith('/')) return safeInternalRoute(trimmed, fallback)
  if (options.allowBlob && trimmed.toLowerCase().startsWith('blob:')) return trimmed
  try {
    const url = new URL(trimmed)
    if (url.username || url.password) return fallback
    if (url.protocol === 'https:') return trimmed
  } catch {
    return fallback
  }
  return fallback
}

export function safeImageUrl(raw: string | null | undefined, fallback = ''): string {
  if (!raw) return fallback
  const trimmed = String(raw).trim()
  if (!trimmed || CONTROL_CHARACTERS.test(trimmed)) return fallback

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return safeInternalRoute(trimmed, fallback)
  if (trimmed.toLowerCase().startsWith('data:image/')) return trimmed
  if (trimmed.toLowerCase().startsWith('blob:')) return trimmed

  const protocolRelative = trimmed.startsWith('//')
  if (protocolRelative && (trimmed.startsWith('///') || trimmed.includes('\\'))) return fallback
  try {
    const url = new URL(protocolRelative ? `https:${trimmed}` : trimmed)
    if (url.username || url.password || !url.hostname) return fallback
    if (url.protocol === 'https:') return protocolRelative ? `https:${trimmed}` : trimmed
    if (url.protocol === 'http:' && TRUSTED_LEGACY_TENCENT_AVATAR_HOSTS.has(url.hostname.toLowerCase())) {
      url.protocol = 'https:'
      return url.toString()
    }
  } catch {
    // 解析失败 → 不是合法图片 URL，丢弃
  }

  return fallback
}

/**
 * 给 backgroundImage CSS 用：
 *   :style="{ backgroundImage: bgImage(profile.banner) }"
 *
 * 拼好 url(...) + 安全清洗，banner 缺失或不安全时返回 undefined（让 Vue 不渲染该样式）。
 * 同时 escape 一下 url 内的引号 / 反斜杠，避免 CSS 语法注入。
 */
export function bgImage(raw: string | null | undefined): string | undefined {
  const safe = safeUrl(raw)
  if (!safe) return undefined
  // CSS url(...) 里的危险字符仅限制于反斜杠和引号；做最小转义
  const escaped = safe.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  return `url("${escaped}")`
}
