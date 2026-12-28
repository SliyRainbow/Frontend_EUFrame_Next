import type { GalleryCardData, GameCardData, LiteratureBookData, ContentRecommendationItem, VideoCardData } from '../../../types/content'
import { isRecommendableContentType } from '../../../types/content'
import type { MusicTrackData } from '../../../types/music'
import { formatBusinessTimestamp } from '../../../utils/dateTime'
import { safeImageUrl } from '../../../utils/safeUrl'
import type { ContentFeedItem } from '../model/feed'
import { normalizeGamePlatforms } from './gameInfo'

function stableHue(value: string | number): number {
  const source = String(value)
  return Array.from(source).reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360
}

function authorName(content: ContentFeedItem): string {
  return content.authorNickname?.trim() || '未知用户'
}

/** 统一格式化作品与动态流的互动计数（满 10000 格式化为带一位小数的「x.x万」）。 */
export function formatCount(value: number | null): string {
  const count = value ?? 0
  if (count >= 10000) {
    return `${(count / 10000).toFixed(1)}万`
  }
  return String(count)
}

/**
 * 将毫秒时长格式化为 `MM:SS` 或 `HH:MM:SS`；时长缺失或无效时返回空字符串，供卡片隐藏时长角标。
 */
export function formatDurationMs(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value < 0) return ''
  const total = Math.floor(value / 1000)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  return hours > 0
    ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    : `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function formatLiteratureWords(wordCount: number | null | undefined): string {
  if (!wordCount || wordCount <= 0) return ''
  if (wordCount < 10_000) return `${wordCount}字`
  return `${(wordCount / 10_000).toFixed(1).replace(/\.0$/, '')}万字`
}

function previewText(content: ContentFeedItem, key: string, fallback: string): string {
  const preview = content.preview
  if (!preview) return fallback
  if (key === 'duration' && (preview.kind === 'VIDEO' || preview.kind === 'MUSIC')) {
    return formatDurationMs(preview.durationMs)
  }
  if (preview.kind === 'MUSIC' && key === 'artist') return preview.artist?.trim() || fallback
  if (preview.kind === 'MUSIC' && key === 'album') return preview.album?.trim() || fallback
  if (preview.kind === 'LITERATURE' && key === 'words') return formatLiteratureWords(preview.wordCount) || fallback
  if (preview.kind === 'GAME' && key === 'engine') return preview.engine
  return fallback
}

export function mapContentToRecommendation(content: ContentFeedItem): ContentRecommendationItem | null {
  const type = content.type?.toUpperCase()
  if (!isRecommendableContentType(type)) return null
  return {
    id: String(content.id),
    type,
    title: content.title,
    coverUrl: content.coverUrl ?? '',
    author: authorName(content),
    avatarUrl: content.authorAvatar,
    duration: previewText(content, 'duration', ''),
    views: formatCount(content.viewCount)
  }
}

export function mapContentToVideoCard(content: ContentFeedItem): VideoCardData {
  return {
    editorRecommendation: content.editorRecommendation?.trim() || '',
    id: String(content.id),
    title: content.title,
    summary: content.summary?.trim() || '',
    coverUrl: content.coverUrl,
    uploader: authorName(content),
    avatarUrl: content.authorAvatar,
    avatarHue: stableHue(content.authorId ?? content.id),
    plays: formatCount(content.viewCount),
    likes: formatCount(content.likeCount),
    danmaku: formatCount(content.commentCount),
    duration: previewText(content, 'duration', ''),
    relativeTime: formatBusinessTimestamp(content.createdAt, { preset: 'isoDate', emptyFallback: '刚刚' }),
    followed: false,
    thumbHue: stableHue(content.id),
    tags: [...content.tags]
  }
}

function pickRatio(content: ContentFeedItem): GalleryCardData['ratio'] {
  if (content.preview?.kind === 'GALLERY') return content.preview.aspectRatio
  return '16:9'
}

export function mapContentToGalleryCard(content: ContentFeedItem): GalleryCardData {
  return {
    editorRecommendation: content.editorRecommendation?.trim() || '',
    id: String(content.id),
    title: content.title,
    summary: content.summary?.trim() || '',
    coverUrl: content.coverUrl,
    coverWidth: content.coverWidth ?? null,
    coverHeight: content.coverHeight ?? null,
    author: authorName(content),
    avatarUrl: content.authorAvatar,
    ratio: pickRatio(content),
    tags: [...content.tags],
    views: formatCount(content.viewCount),
    likes: formatCount(content.likeCount),
    ago: formatBusinessTimestamp(content.createdAt, { preset: 'isoDate', emptyFallback: '刚刚' }),
    thumbHue: stableHue(content.id)
  }
}

export function mapContentToGameCard(content: ContentFeedItem): GameCardData {
  const gamePreview = content.preview?.kind === 'GAME' ? content.preview : null
  const coverUrl = safeImageUrl(content.coverUrl)
  const screenshots: string[] = []
  const seen = new Set<string>(coverUrl ? [coverUrl] : [])
  for (const raw of gamePreview?.screenshots ?? []) {
    const safe = safeImageUrl(raw)
    if (!safe || seen.has(safe)) continue
    seen.add(safe)
    screenshots.push(safe)
    if (screenshots.length >= 4) break
  }
  return {
    editorRecommendation: content.editorRecommendation?.trim() || '',
    id: String(content.id),
    title: content.title,
    summary: content.summary ?? '',
    author: authorName(content),
    avatarUrl: content.authorAvatar,
    coverUrl: content.coverUrl,
    ratio: '16:9',
    thumbHue: stableHue(content.id),
    engine: gamePreview?.engine?.trim() || undefined,
    platforms: normalizeGamePlatforms(gamePreview?.platforms),
    screenshots,
    tags: [...content.tags],
    views: formatCount(content.viewCount),
    likes: formatCount(content.likeCount),
    ago: formatBusinessTimestamp(content.createdAt, { preset: 'isoDate', emptyFallback: '刚刚' })
  }
}

export function mapContentToLiteratureBook(content: ContentFeedItem): LiteratureBookData {
  return {
    editorRecommendation: content.editorRecommendation?.trim() || '',
    id: String(content.id),
    title: content.title,
    summary: content.summary ?? '',
    author: authorName(content),
    avatarUrl: content.authorAvatar,
    coverUrl: content.coverUrl ?? '',
    words: previewText(content, 'words', ''),
    // 搜索通用投影未携带文学预览字段时置为 0，由卡片隐藏阅读时长项。
    readingMinutes: content.preview?.kind === 'LITERATURE' ? content.preview.readingMinutes : 0,
    views: formatCount(content.viewCount),
    likes: formatCount(content.likeCount),
    tags: [...content.tags]
  }
}

export function mapContentToMusicTrack(content: ContentFeedItem, rank = 1): MusicTrackData {
  return {
    editorRecommendation: content.editorRecommendation?.trim() || '',
    id: String(content.id),
    rank,
    title: content.title,
    author: authorName(content),
    avatarUrl: content.authorAvatar,
    artist: previewText(content, 'artist', '未知音乐人'),
    album: previewText(content, 'album', '单曲'),
    summary: content.summary ?? '',
    duration: previewText(content, 'duration', ''),
    coverHue: stableHue(content.id),
    coverUrl: content.coverUrl,
    tags: [...content.tags],
    date: formatBusinessTimestamp(content.createdAt, { preset: 'isoDate', emptyFallback: '刚刚' }),
    views: formatCount(content.viewCount),
    likes: formatCount(content.likeCount)
  }
}
