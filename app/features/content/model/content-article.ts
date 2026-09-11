export type ContentArticleType = 'VIDEO' | 'MUSIC' | 'LITERATURE' | 'GALLERY' | 'GAME'
export type ArticleStatus = 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' | 'REJECTED' | 'ARCHIVED'
export type ArticleVisibility = 'PUBLIC' | 'MEMBERS_ONLY' | 'PRIVATE' | 'UNLISTED'

export interface MediaSource {
  id: string
  url: string
  mimeType: string
  byteSize: number
  durationMs: number | null
  width: number | null
  height: number | null
}

export interface ArticleAuthor {
  id: string
  displayName: string
  avatarUrl: string
}

export interface ArticleStats {
  views: number
  likes: number
  comments: number
  favorites: number
}

export interface VideoSubtitle {
  id: string
  languageTag: string
  label: string
  format: 'VTT' | 'SRT' | 'ASS' | 'SSA' | 'TTML'
  defaultSubtitle: boolean
  source: MediaSource
}

export interface VideoEpisode {
  id: string
  title: string
  position: number
  preview: boolean
  source: MediaSource
  poster: MediaSource | null
  subtitles: VideoSubtitle[]
}

export interface MusicLyrics {
  id: string
  languageTag: string
  format: 'PLAIN' | 'LRC' | 'TTML'
  contentText: string | null
  source: MediaSource | null
  offsetMs: number
  defaultLyrics: boolean
}

export interface MusicTrack {
  id: string
  title: string
  artist: string
  discNumber: number
  trackNumber: number
  position: number
  source: MediaSource
  cover: MediaSource | null
  lyrics: MusicLyrics[]
}

export type ArticleTypedContent =
  | { kind: 'VIDEO'; episodes: VideoEpisode[] }
  | { kind: 'MUSIC'; albumTitle: string; albumArtist: string; releaseDate: string | null; tracks: MusicTrack[] }
  | { kind: 'LITERATURE'; wordCount: number; readingMinutes: number }
  | { kind: 'GALLERY'; layoutStyle: 'MASONRY' | 'GRID' | 'SLIDESHOW'; images: Array<{ id: string; position: number; title: string; caption: string; altText: string; source: MediaSource; thumbnail: MediaSource | null }> }
  | { kind: 'GAME'; developer: string; engine: string; releaseDate: string | null; packages: Array<{ id: string; platform: string; architecture: string; versionName: string; position: number; source: MediaSource }> }

export interface ContentArticleDetail {
  id: string
  authorId: string
  type: ContentArticleType
  status: ArticleStatus
  visibility: ArticleVisibility
  slug: string | null
  title: string
  summary: string
  bodyHtml: string
  rating: 'GENERAL' | 'TEEN' | 'MATURE' | 'ADULT'
  publishedAt: string | null
  updatedAt: string
  version: number
  tags: string[]
  taxonomy: ArticleTaxonomyTerm[]
  cover: MediaSource | null
  author: ArticleAuthor | null
  stats: ArticleStats
  content: ArticleTypedContent
}

export interface ArticleTaxonomyTerm {
  dimensionKey: string
  dimensionNameZh: string
  dimensionNameEn: string
  termId: string
  termKey: string
  termNameZh: string
  termNameEn: string
}
