import type { ApiResult, FetchOptions } from '../../../services/http'

export type ContentFeedType = 'video' | 'music' | 'literature' | 'gallery' | 'game'
/**
 * latest 按发布时间；trending 按随时间衰减的互动热度（首页「推荐」的游客版、各频道的「热门」），
 * 只有它能带 seed 打乱（换一换）；curated 用于分区顶部 Hero 板块（编辑精选优先，不足位按热度补齐）。
 */
export type ContentFeedSort = 'latest' | 'trending' | 'curated'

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
  editorRecommendation?: string | null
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
  /**
   * 这一串的种子（推荐会话、打乱后的热度）：列表快照记下它，重新取第一页时带回去，拿到的还是同一串。
   * 不带这个字段的接口（频道列表）不动快照里已有的种子。
   */
  seed?: number | null
  /**
   * 这一串是不是按他本人的兴趣排的（登录且开着个性化推荐）：是的话卡片上才给「不感兴趣」。
   * 与 seed 一样，不带这个字段的接口不动快照里已有的值。
   */
  personalized?: boolean
  /** 推荐排序快照标识；服务器重建快照时改变，用于清理旧游标。 */
  batchId?: string | null
}

export interface ContentFeedParams {
  type?: ContentFeedType
  sort?: ContentFeedSort
  cursor?: string
  size?: number
  /** 子分类 key（可选）；配合 type 使用，只拉该分区下关联了此子分类的内容。 */
  category?: string
  /** 换一换的随机种子（只配合 trending，只在第一页带）；后续页的种子随游标带回 */
  seed?: number
}

/** 换一换的随机种子：只要求每次不同，不涉及安全，不必用密码学随机数。 */
export function randomFeedSeed(): number {
  return Math.floor(Math.random() * 2_147_483_647) + 1
}

export interface ContentFeedRequest extends ContentFeedParams {
  apiBase?: string
}

export interface ContentFeedFetchOptions extends Pick<FetchOptions, 'baseURL' | 'signal' | 'credentials' | 'retry'> {
  query: ContentFeedParams
}

export interface ContentFeedRequestContext {
  signal?: AbortSignal
}
