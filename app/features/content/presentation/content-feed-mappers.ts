import type { GalleryCardData, GameCardData, LiteratureBookData, ContentRecommendationItem, VideoCardData } from '../../../types/content'
import { isRecommendableContentType } from '../../../types/content'
import type { MusicTrackData } from '../../../types/music'
import type { ContentFeedItem } from '../model/content-feed'

function stableHue(value: string | number): number {
  const source = String(value)
  return Array.from(source).reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360
}

function authorName(content: ContentFeedItem): string {
  return content.authorNickname?.trim() || '未知用户'
}

/** 卡片与动态流上的计数：过万写作「1.2万」，同一处定义免得各处取整方式不一。 */
export function formatCount(value: number | null): string {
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

/**
 * 时长未知一律给空串，卡片据此不渲染时长角标。
 *
 * 不能回落成 '00:00'：那是一个看起来很确定的假数据。个人主页的作品/收藏列表
 * 走搜索视图，preview 整个为空，以前每个视频都顶着一个 00:00。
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

function previewText(content: ContentFeedItem, key: string, fallback: string): string {
  const preview = content.preview
  if (!preview) return fallback
  if (key === 'duration' && (preview.kind === 'VIDEO' || preview.kind === 'MUSIC')) {
    return formatDurationMs(preview.durationMs)
  }
  if (preview.kind === 'MUSIC' && key === 'artist') return preview.artist?.trim() || fallback
  if (preview.kind === 'MUSIC' && key === 'album') return preview.album?.trim() || fallback
  if (preview.kind === 'LITERATURE' && key === 'words') return `${preview.wordCount}字`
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
    relativeTime: formatDate(content.createdAt),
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
    ago: formatDate(content.createdAt),
    thumbHue: stableHue(content.id)
  }
}

export function mapContentToGameCard(content: ContentFeedItem): GameCardData {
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
    engine: content.preview?.kind === 'GAME' ? content.preview.engine : undefined,
    tags: [...content.tags],
    views: formatCount(content.viewCount),
    likes: formatCount(content.likeCount),
    ago: formatDate(content.createdAt)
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
    // 没有文学预览（搜索卡片只带通用字段）时时长未知，给 0 让书卡不显示，而不是凭空写 1 分钟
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
    date: formatDate(content.createdAt),
    views: formatCount(content.viewCount),
    likes: formatCount(content.likeCount)
  }
}
