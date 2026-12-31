import { safeImageUrl } from './safeUrl'

const KNOWN_IMAGE_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'avif',
  'svg',
  'bmp',
  'ico',
  'heic',
  'heif',
  'tif',
  'tiff'
])

const MIME_TO_EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
  'image/bmp': 'bmp',
  'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/tiff': 'tiff'
}

const GENERIC_URL_STEMS = new Set(['content', 'image', 'media', 'file', 'download', 'raw', 'original'])
const UNSAFE_FILENAME_CHARS = /[\\/:*?"<>|\u0000-\u001F\u007F]+/g
const MAX_FILENAME_STEM_LENGTH = 80

export interface ImageDownloadFilenameOptions {
  alt?: string
  title?: string
  index?: number
  total?: number
  contentType?: string
}

export interface DownloadImageOptions extends ImageDownloadFilenameOptions {
  onBlobUrlCreated?: (objectUrl: string) => void
}

export type ImageDownloadMode = 'blob' | 'anchor' | 'new-tab' | 'skipped'

export interface DownloadImageResult {
  mode: ImageDownloadMode
  filename: string
}

function sanitizeStem(raw: string): string {
  return raw
    .replace(UNSAFE_FILENAME_CHARS, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\-\s]+|[.\-\s]+$/g, '')
    .slice(0, MAX_FILENAME_STEM_LENGTH)
    .replace(/[.\-\s]+$/g, '')
}

function extensionFromMime(mime?: string): string {
  if (!mime) return ''
  const normalized = mime.split(';')[0]?.trim().toLowerCase() ?? ''
  return MIME_TO_EXTENSION[normalized] ?? ''
}

function parseUrlParts(src: string): { stem: string, extension: string } {
  const lower = src.toLowerCase()
  if (lower.startsWith('data:image/')) {
    const mimeMatch = /^data:(image\/[a-z0-9.+-]+)/i.exec(src)
    return { stem: '', extension: extensionFromMime(mimeMatch?.[1]) }
  }
  if (lower.startsWith('blob:')) {
    return { stem: '', extension: '' }
  }

  let pathname: string
  try {
    pathname = new URL(src, 'https://euframe.invalid').pathname
  } catch {
    return { stem: '', extension: '' }
  }

  const rawSegment = pathname.split('/').filter(Boolean).pop() ?? ''
  if (!rawSegment) return { stem: '', extension: '' }

  let decoded: string
  try {
    decoded = decodeURIComponent(rawSegment)
  } catch {
    decoded = rawSegment
  }

  const dotIndex = decoded.lastIndexOf('.')
  if (dotIndex > 0 && dotIndex < decoded.length - 1) {
    const candidateExt = decoded.slice(dotIndex + 1).toLowerCase()
    if (KNOWN_IMAGE_EXTENSIONS.has(candidateExt)) {
      return {
        stem: decoded.slice(0, dotIndex),
        extension: candidateExt
      }
    }
  }

  return { stem: decoded, extension: '' }
}

/**
 * 为灯箱内正在预览的图片生成安全、可读的下载文件名。
 */
export function resolveImageDownloadFilename(src: string, options: ImageDownloadFilenameOptions = {}): string {
  const { stem: urlStem, extension: urlExtension } = parseUrlParts(src)
  const extension = urlExtension || extensionFromMime(options.contentType)

  const sanitizedAlt = sanitizeStem(options.alt ?? '')
  const sanitizedTitle = sanitizeStem(options.title ?? '')
  const sanitizedUrlStem = sanitizeStem(urlStem)
  const usableUrlStem = sanitizedUrlStem && !GENERIC_URL_STEMS.has(sanitizedUrlStem.toLowerCase())
    ? sanitizedUrlStem
    : ''

  let base = sanitizedAlt || sanitizedTitle || usableUrlStem || 'image'
  if (!sanitizedAlt && sanitizedTitle && options.total && options.total > 1 && typeof options.index === 'number') {
    base = `${sanitizedTitle}-${options.index + 1}`
  }

  if (!extension) return base
  const suffix = `.${extension}`
  if (base.toLowerCase().endsWith(suffix)) return base
  return `${base}${suffix}`
}

function triggerAnchorDownload(href: string, filename: string) {
  const anchor = document.createElement('a')
  anchor.href = href
  anchor.download = filename
  anchor.rel = 'noopener'
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
}

function isSameOriginUrl(url: string): boolean {
  try {
    const parsed = new URL(url, window.location.href)
    return parsed.origin === window.location.origin
  } catch {
    return false
  }
}

/**
 * 触发当前预览图片的浏览器下载：
 * 1. `data:` / `blob:` 直接通过 `<a download>` 保存；
 * 2. 同源与允许 CORS 的远端图片优先拉取 Blob 后保存（可保留推导文件名与扩展名）；
 * 3. 拉取失败时，同源退回 `<a download>`，跨域则安全打开新标签页供浏览器保存。
 */
export async function downloadImageFile(src: string, options: DownloadImageOptions = {}): Promise<DownloadImageResult> {
  const safeSrc = safeImageUrl(src)
  if (!safeSrc || typeof document === 'undefined' || typeof window === 'undefined') {
    return { mode: 'skipped', filename: '' }
  }

  const lower = safeSrc.toLowerCase()
  if (lower.startsWith('data:image/') || lower.startsWith('blob:')) {
    const filename = resolveImageDownloadFilename(safeSrc, options)
    triggerAnchorDownload(safeSrc, filename)
    return { mode: 'anchor', filename }
  }

  const sameOrigin = isSameOriginUrl(safeSrc)
  if (typeof fetch === 'function' && typeof URL.createObjectURL === 'function') {
    try {
      const response = await fetch(safeSrc, {
        credentials: sameOrigin ? 'same-origin' : 'omit'
      })
      if (response.ok) {
        const blob = await response.blob()
        if (blob.size > 0 && !blob.type.toLowerCase().startsWith('text/html')) {
          const filename = resolveImageDownloadFilename(safeSrc, {
            ...options,
            contentType: blob.type || response.headers.get('content-type') || options.contentType
          })
          const objectUrl = URL.createObjectURL(blob)
          triggerAnchorDownload(objectUrl, filename)
          if (options.onBlobUrlCreated) {
            options.onBlobUrlCreated(objectUrl)
          } else {
            setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
          }
          return { mode: 'blob', filename }
        }
      }
    } catch {
      // Cross-origin CORS restrictions or transient network errors fall through to safe fallback below.
    }
  }

  const filename = resolveImageDownloadFilename(safeSrc, options)
  if (sameOrigin) {
    triggerAnchorDownload(safeSrc, filename)
    return { mode: 'anchor', filename }
  }

  window.open(safeSrc, '_blank', 'noopener,noreferrer')
  return { mode: 'new-tab', filename }
}
