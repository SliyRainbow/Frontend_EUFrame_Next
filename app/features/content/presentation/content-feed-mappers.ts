import type { ReadingCardData, VisualCardData } from '../../../types/content-cards'
import type { GalleryCardData, GameCardData, LiteratureBookData, ContentRecommendationItem, VideoCardData } from '../../../types/content'
import type { MusicTrackData } from '../../../types/music'
import type { ContentFeedItem } from '../model/content-feed'

function stableHue(value: string | number): number {
  const source = String(value)
  return Array.from(source).reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360
}

function authorName(content: ContentFeedItem): string {
  return content.authorNickname?.trim() || '未知用户'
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

function formatDurationMs(value: number | null | undefined): string {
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
  if (preview.kind === 'MUSIC' && key === 'artist') return preview.artist
  if (preview.kind === 'MUSIC' && key === 'album') return preview.album
  if (preview.kind === 'LITERATURE' && key === 'words') return `${preview.wordCount}字`
  if (preview.kind === 'GAME' && key === 'engine') return preview.engine
  return fallback
}

export function mapContentToRecommendation(content: ContentFeedItem): ContentRecommendationItem | null {
  const type = content.type?.toUpperCase()
  if (type !== 'VIDEO' && type !== 'MUSIC' && type !== 'GALLERY') return null
  return {
    id: String(content.id),
    type,
    title: content.title,
    coverUrl: content.coverUrl ?? '',
    subtitle: type === 'MUSIC'
      ? previewText(content, 'artist', '未知音乐人')
      : authorName(content),
    duration: previewText(content, 'duration', ''),
    views: formatCount(content.viewCount)
  }
}

export function mapContentToVideoCard(content: ContentFeedItem): VideoCardData {
  return {
    id: String(content.id),
    title: content.title,
    coverUrl: content.coverUrl,
    uploader: authorName(content),
    avatarUrl: content.authorAvatar,
    avatarHue: stableHue(content.authorId ?? content.id),
    plays: formatCount(content.viewCount),
    danmaku: formatCount(content.commentCount),
    duration: previewText(content, 'duration', '00:00'),
    relativeTime: formatDate(content.createdAt),
    followed: false,
    thumbHue: stableHue(content.id)
  }
}

function pickRatio(content: ContentFeedItem): VisualCardData['ratio'] {
  if (content.preview?.kind === 'GALLERY') return content.preview.aspectRatio
  return '16:9'
}

export function mapContentToVisualCard(content: ContentFeedItem): VisualCardData {
  return {
    id: String(content.id),
    title: content.title,
    coverUrl: content.coverUrl,
    author: authorName(content),
    ago: formatDate(content.createdAt),
    ratio: pickRatio(content),
    thumbHue: stableHue(content.id)
  }
}

export function mapContentToGalleryCard(content: ContentFeedItem): GalleryCardData {
  return {
    id: String(content.id),
    title: content.title,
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

export function mapContentToReadingCard(content: ContentFeedItem): ReadingCardData {
  return {
    id: String(content.id),
    title: content.title,
    summary: content.summary ?? '',
    author: authorName(content),
    coverUrl: content.coverUrl,
    words: previewText(content, 'words', ''),
    ago: formatDate(content.createdAt),
    tags: [...content.tags]
  }
}

export function mapContentToLiteratureBook(content: ContentFeedItem): LiteratureBookData {
  const wordCount = content.preview?.kind === 'LITERATURE' ? content.preview.wordCount : 0
  return {
    id: String(content.id),
    title: content.title,
    summary: content.summary ?? '',
    author: authorName(content),
    avatarUrl: content.authorAvatar,
    coverUrl: content.coverUrl ?? '',
    words: previewText(content, 'words', ''),
    readingMinutes: content.preview?.kind === 'LITERATURE' ? content.preview.readingMinutes : Math.max(1, Math.round(wordCount / 300)),
    views: formatCount(content.viewCount),
    likes: formatCount(content.likeCount),
    tags: [...content.tags]
  }
}

export function mapContentToMusicTrack(content: ContentFeedItem, rank = 1): MusicTrackData {
  return {
    id: String(content.id),
    rank,
    title: content.title,
    artist: previewText(content, 'artist', '未知音乐人'),
    album: previewText(content, 'album', '单曲'),
    summary: content.summary ?? '',
    duration: previewText(content, 'duration', '00:00'),
    coverHue: stableHue(content.id),
    coverUrl: content.coverUrl,
    tags: [...content.tags],
    date: formatDate(content.createdAt),
    views: formatCount(content.viewCount),
    likes: formatCount(content.likeCount)
  }
}
