import type { ApiData, FetchOptions } from '../../../services/http'

export type ContentFeedType = 'video' | 'music' | 'literature' | 'gallery' | 'game'
/**
 * 信息流排序模式：
 * - `latest`：按发布时间倒序；
 * - `trending`：按随时间衰减的互动热度排序（支持配合 `seed` 执行确定性加权轮换）；
 * - `curated`：用于分区首屏精选位，优先返回编辑精选作品，不足席位按热度自动补齐。
 */
export type ContentFeedSort = 'latest' | 'trending' | 'curated'

export type ContentFeedPreview
  = | { kind: 'VIDEO', durationMs: number | null }
    | { kind: 'MUSIC', artist: string, album: string, durationMs: number | null }
    | { kind: 'LITERATURE', wordCount: number, readingMinutes: number }
    | { kind: 'GALLERY', layoutStyle: string, aspectRatio: '1:1' | '4:5' | '16:9' }
    | { kind: 'GAME', engine: string, platforms?: string[], screenshots?: string[] }
export type { ApiData }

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
   * 当前序列的确定性随机种子（用于个性化推荐会话与热度轮换）：
   * 列表快照保存该值以便首屏刷新时复现同一排序序列；未返回该字段的接口保留快照既有值。
   */
  seed?: number | null
  /**
   * 标识当前结果是否基于当前登录用户的兴趣画像生成（仅在个性化推荐结果中开启「不感兴趣」反馈入口）；
   * 未返回该字段的接口保留快照既有值。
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
  /** 子分类标识（可选）；配合 `type` 筛选当前分区下关联该分类词条的作品。 */
  category?: string
  /** 热度轮换随机种子（仅配合 `trending` 在首页请求携带，后续分页由服务端游标承载）。 */
  seed?: number
}

/** 生成用于信息流「换一换」的正整数非加密随机种子。 */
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
