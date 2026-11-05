/**
 * 上传规则的纯函数：缺省规则、按扩展名预检、选文件框的 accept、大小的写法。
 * 规则本身由后台「上传设置」配置、经公开站点设置下发（见 useUploadPolicy）。
 */
import type { UploadCategoryKey, UploadRule } from '../types/system'

const MB = 1024 * 1024
const GB = 1024 * MB

export const UPLOAD_CATEGORIES: readonly UploadCategoryKey[] = [
  'image', 'video', 'audio', 'subtitle', 'lyrics', 'archive', 'document', 'siteImage'
]

/**
 * 与后端 UploadCategory 的缺省一致。站点设置还没取到或取失败时用它提示和预检——
 * 真正的拦截在上传接口，前端只是让作者早点知道。
 */
export function defaultUploadRules(): Record<UploadCategoryKey, UploadRule> {
  const image = { extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp'], maxBytes: 25 * MB }
  return {
    image,
    video: { extensions: ['mp4', 'webm', 'ogv', 'mov'], maxBytes: 5 * GB },
    audio: { extensions: ['mp3', 'm4a', 'flac', 'ogg', 'wav', 'aac'], maxBytes: GB },
    subtitle: { extensions: ['vtt', 'srt', 'ttml'], maxBytes: 10 * MB },
    lyrics: { extensions: ['lrc', 'ttml', 'txt'], maxBytes: 10 * MB },
    archive: { extensions: ['zip', '7z', 'rar', 'apk'], maxBytes: 2 * GB },
    document: { extensions: ['pdf', 'txt'], maxBytes: 100 * MB },
    siteImage: { ...image, extensions: [...image.extensions] }
  }
}

/** 每类单独兜底：某类缺失或读到坏值只让那一类用缺省 */
export function normalizeUploadRules(value: unknown): Record<UploadCategoryKey, UploadRule> {
  const defaults = defaultUploadRules()
  const source = value !== null && typeof value === 'object' ? value as Record<string, unknown> : {}
  const rules = Object.fromEntries(UPLOAD_CATEGORIES.map((category) => {
    const raw = source[category] as Partial<Record<keyof UploadRule, unknown>> | null | undefined
    const extensions = Array.isArray(raw?.extensions)
      ? raw.extensions.filter((item): item is string => typeof item === 'string' && item.length > 0).map(item => item.toLowerCase())
      : defaults[category].extensions
    const maxBytes = typeof raw?.maxBytes === 'number' && Number.isFinite(raw.maxBytes) && raw.maxBytes > 0
      ? raw.maxBytes
      : defaults[category].maxBytes
    return [category, { extensions, maxBytes }]
  })) as Record<UploadCategoryKey, UploadRule>
  // 保留旧公开键，头像、Banner 与作品图片始终共用图片规则。
  rules.siteImage = { ...rules.image, extensions: [...rules.image.extensions] }
  return rules
}

/** 文件名的扩展名（小写），与后端取法一致：最后一个点之后的 1 到 10 位字母数字 */
export function fileExtension(name: string): string {
  const dot = name.lastIndexOf('.')
  if (dot < 0 || dot === name.length - 1) return ''
  const extension = name.slice(dot + 1).toLowerCase()
  return /^[a-z0-9]{1,10}$/.test(extension) ? extension : ''
}

export type UploadRejection = 'closed' | 'extension' | 'size'

export function checkUpload(file: Pick<File, 'name' | 'size'>, rule: UploadRule): UploadRejection | null {
  if (!rule.extensions.length) return 'closed'
  if (!rule.extensions.includes(fileExtension(file.name))) return 'extension'
  if (file.size > rule.maxBytes) return 'size'
  return null
}

/** 选文件框的 accept 按扩展名写：浏览器给 .7z、.lrc 这类文件报不出可靠的类型 */
export function acceptAttribute(rule: UploadRule): string {
  return rule.extensions.map(extension => `.${extension}`).join(',')
}

/** 与后端提示同一种写法：整 GB 写 GB，其余写 MB */
export function uploadSizeLabel(bytes: number): string {
  const megabytes = Math.max(1, Math.floor(bytes / MB))
  return megabytes % 1024 === 0 ? `${megabytes / 1024} GB` : `${megabytes} MB`
}

/** 媒体类型（后端 MediaKind）对应的上传类别；「其他」没有上传入口 */
export function uploadCategoryOfMediaKind(kind: string): UploadCategoryKey | null {
  switch (kind) {
    case 'IMAGE': return 'image'
    case 'VIDEO': return 'video'
    case 'AUDIO': return 'audio'
    case 'SUBTITLE': return 'subtitle'
    case 'LYRICS': return 'lyrics'
    case 'ARCHIVE': return 'archive'
    case 'DOCUMENT': return 'document'
    default: return null
  }
}
