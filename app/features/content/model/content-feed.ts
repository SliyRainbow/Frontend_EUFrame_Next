import type { ApiResult } from '../../../services/http'

export type ContentFeedType = 'video' | 'music' | 'literature' | 'gallery' | 'game'
export type ContentFeedSort = 'latest' | 'popular'

export type ContentFeedPreview =
  | { kind: 'VIDEO'; durationMs: number | null }
  | { kind: 'MUSIC'; artist: string; album: string; durationMs: number | null }
  | { kind: 'LITERATURE'; wordCount: number; readingMinutes: number }
  | { kind: 'GALLERY'; layoutStyle: string; aspectRatio: '1:1' | '4:5' | '16:9' }
  | { kind: 'GAME'; engine: string }
export type { ApiResult }

export interface ContentFeedItem {
  id: number | string
  authorId: number | string
  title: string
  coverUrl: string | null
  coverWidth?: number | null
  coverHeight?: number | null
  summary: string | null
  type: Uppercase<ContentFeedType>
  viewCount: number
  likeCount: number
  commentCount: number
  favoriteCount: number
  createdAt: string | null
  authorNickname: string | null
  authorAvatar: string | null
  tags: string[]
  preview?: ContentFeedPreview | null
}

export interface CursorPageDTO<T> {
  items: T[]
  nextCursor: string | null
  hasMore: boolean
  size: number
}

export interface ContentFeedParams {
  type?: ContentFeedType
  sort?: ContentFeedSort
  cursor?: string
  size?: number
  /** 子分类 key（可选）；配合 type 使用，只拉该分区下关联了此子分类的内容。 */
  category?: string
}

export interface ContentFeedRequest extends ContentFeedParams {
  apiBase?: string
}

export interface ContentFeedFetchOptions {
  query: ContentFeedParams
  baseURL?: string
  signal?: AbortSignal
}

export interface ContentFeedRequestContext {
  signal?: AbortSignal
}
