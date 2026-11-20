import type { DownloadPolicy, ContentDownloadsView } from './content-download-settings'
import type { GameArchitecture, GamePlatform } from './game'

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

export interface GamePackage {
  id: string
  /** 资源说明，如「本体」「中文语言包」；可为空串 */
  label: string
  /** 作者上传时的文件名；媒体地址里未必带原名 */
  fileName: string
  platform: GamePlatform
  architecture: GameArchitecture
  position: number
  source: MediaSource
}

/**
 * 网盘链接。公开详情里只有名称、平台与域名；url、extractionCode 仅作者编辑自己的作品时带回，
 * 读者要完整地址得登录后走单独的发放接口。
 */
export interface GameDownloadLink {
  id: string
  label: string
  platform: GamePlatform
  host: string
  position: number
  url: string | null
  downloadPolicy?: DownloadPolicy
  extractionCode: string | null
}

export interface GameRelease {
  id: string
  /** 空串表示未标注版本 */
  versionName: string
  releaseDate: string | null
  notes: string
  position: number
  packages: GamePackage[]
  links: GameDownloadLink[]
}

export interface GameShowcaseMedia {
  position: number
  label: string
  source: MediaSource
}

/**
 * 小说目录里的一章，按顺序；正文按章单独读取。publishedAt 为这一章首次对读者可见的时间，缺失时为 null。
 * 修订稿（只有作者与审核员看得到）里新加的章节 id 为空串；改过或新加的章节带着那一版正文 bodyHtml——
 * 那一版还不在章节表里，没法按章读取。
 */
export interface LiteratureChapterEntry {
  id: string
  title: string
  position: number
  wordCount: number
  publishedAt: string | null
  bodyHtml?: string
}

export type ArticleTypedContent =
  | { kind: 'VIDEO'; episodes: VideoEpisode[] }
  | { kind: 'MUSIC'; albumTitle: string; albumArtist: string; releaseDate: string | null; tracks: MusicTrack[] }
  | { kind: 'LITERATURE'; wordCount: number; readingMinutes: number; chapters: LiteratureChapterEntry[] }
  | { kind: 'GALLERY'; layoutStyle: 'MASONRY' | 'GRID' | 'SLIDESHOW'; images: Array<{ id: string; position: number; title: string; caption: string; altText: string; source: MediaSource; thumbnail: MediaSource | null }> }
  | { kind: 'GAME'; developer: string; engine: string; releaseDate: string | null; releases: GameRelease[]; media?: GameShowcaseMedia[] }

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
  downloads?: ContentDownloadsView | null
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
