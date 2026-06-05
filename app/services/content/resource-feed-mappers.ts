import type { MusicTrackData, ReadingCardData, VisualCardData } from '../../mocks/sample-content'
import type { GalleryCardData, GameCardData, LiteratureBookData, VideoCardData } from '../../types/content'
import type { ResourceListDTO } from './resource-feed'

function stableHue(value: string | number): number {
  const source = String(value)
  return Array.from(source).reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360
}

function authorName(resource: ResourceListDTO): string {
  return resource.authorNickname?.trim() || '未知用户'
}

function formatCount(value: number | null): string {
  const count = value ?? 0
  if (count >= 10000) {
    return `${(count / 10000).toFixed(1)}万`
  }
  return String(count)
}

function formatDate(value: string | null): string {
  if (!value) return '刚刚'
  return value.slice(0, 10)
}

function extraString(resource: ResourceListDTO, key: string, fallback: string): string {
  const value = resource.extraAttrs?.[key]
  return typeof value === 'string' && value.trim() ? value : fallback
}

export function mapResourceToVideoCard(resource: ResourceListDTO): VideoCardData {
  return {
    id: String(resource.id),
    title: resource.title,
    coverUrl: resource.coverUrl,
    uploader: authorName(resource),
    avatarUrl: resource.authorAvatar,
    avatarHue: stableHue(resource.authorId ?? resource.id),
    plays: formatCount(resource.viewCount),
    danmaku: formatCount(resource.likeCount),
    duration: extraString(resource, 'duration', '00:00'),
    relativeTime: formatDate(resource.createdAt),
    followed: false,
    thumbHue: stableHue(resource.id)
  }
}

// extra_attrs.ratio 由后端 seed 数据写入（图集/游戏/音乐都标了），命中三种
// 已知比例之一才采用，其他值（包括 null/undefined/拼写错误）一律回落 16:9。
function pickRatio(resource: ResourceListDTO): VisualCardData['ratio'] {
  const raw = resource.extraAttrs?.ratio
  if (raw === '1:1' || raw === '4:5' || raw === '16:9') return raw
  return '16:9'
}

export function mapResourceToVisualCard(resource: ResourceListDTO): VisualCardData {
  return {
    id: String(resource.id),
    title: resource.title,
    author: authorName(resource),
    ago: formatDate(resource.createdAt),
    ratio: pickRatio(resource),
    thumbHue: stableHue(resource.id),
    coverUrl: resource.coverUrl
  }
}

export function mapResourceToReadingCard(resource: ResourceListDTO): ReadingCardData {
  return {
    id: String(resource.id),
    title: resource.title,
    summary: resource.summary || '暂无简介',
    author: authorName(resource),
    words: extraString(resource, 'words', '0字'),
    ago: formatDate(resource.createdAt),
    tags: resource.tags?.length ? resource.tags : ['未分类'],
    coverUrl: resource.coverUrl
  }
}

/**
 * 后端 ResourceListDTO 没有 album / rank 字段——
 *   - album：用 summary 兜底（seed 里 summary 一般是"歌曲简介"，跟"专辑名"语义近）
 *   - rank：调用方 enumerate 后传入（榜单顺序由列表页决定，不放进 mapper）
 *   - duration：从 extra_attrs.duration 读取（seed 里都标了"03:42"格式）
 */
export function mapResourceToMusicTrack(resource: ResourceListDTO, rank: number): MusicTrackData {
  return {
    id: String(resource.id),
    rank,
    title: resource.title,
    artist: authorName(resource),
    album: resource.summary?.trim() || '单曲',
    duration: extraString(resource, 'duration', '00:00'),
    coverHue: stableHue(resource.id),
    coverUrl: resource.coverUrl
  }
}

export function mapResourceToGameCard(resource: ResourceListDTO): GameCardData {
  const engineRaw = resource.extraAttrs?.engine
  return {
    id: String(resource.id),
    title: resource.title,
    summary: resource.summary?.trim() || '暂无简介',
    author: authorName(resource),
    coverUrl: resource.coverUrl,
    ratio: pickRatio(resource),
    thumbHue: stableHue(resource.id),
    engine: typeof engineRaw === 'string' && engineRaw.trim() ? engineRaw : undefined,
    tags: resource.tags?.length ? resource.tags : [],
    views: formatCount(resource.viewCount),
    likes: formatCount(resource.likeCount),
    ago: formatDate(resource.createdAt)
  }
}

export function mapResourceToGalleryCard(resource: ResourceListDTO): GalleryCardData {
  return {
    id: String(resource.id),
    title: resource.title,
    author: authorName(resource),
    avatarUrl: resource.authorAvatar,
    coverUrl: resource.coverUrl,
    ratio: pickRatio(resource),
    thumbHue: stableHue(resource.id),
    likes: formatCount(resource.likeCount),
    views: formatCount(resource.viewCount),
    ago: formatDate(resource.createdAt),
    tags: resource.tags?.length ? resource.tags : []
  }
}

// 估读时长：seed 里 words 形如 "12,800字"/"5800字"/"约 1.2 万字"，
// 先剥掉千位逗号 / 空格，再抽数字 + 万字符号，按 300 字/分钟换算。
// 不剥逗号会让 "12,800" 只匹配到 "12" → 1 分钟（之前的 bug）。
function parseWordsToMinutes(words: string): number {
  if (!words) return 0
  const cleaned = words.replace(/[,，\s]/g, '')
  const m = cleaned.match(/([\d.]+)(万)?/)
  if (!m) return 0
  const n = Number(m[1])
  if (!Number.isFinite(n) || n <= 0) return 0
  const total = m[2] ? n * 10000 : n
  return Math.max(1, Math.round(total / 300))
}

export function mapResourceToLiteratureBook(resource: ResourceListDTO): LiteratureBookData {
  const words = extraString(resource, 'words', '0字')
  return {
    id: String(resource.id),
    title: resource.title,
    summary: resource.summary?.trim() || '暂无简介',
    author: authorName(resource),
    avatarUrl: resource.authorAvatar,
    words,
    views: formatCount(resource.viewCount),
    likes: formatCount(resource.likeCount),
    tags: resource.tags?.length ? resource.tags : [],
    coverUrl: resource.coverUrl,
    readingMinutes: parseWordsToMinutes(words)
  }
}
