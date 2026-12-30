import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import { mapContentFeedItem, type ApiFeedItem } from '../../content/api/feed'
import type { ContentFeedItem } from '../../content/model/feed'
import { mapContentToRecommendation } from '../../content/presentation/feedMappers'
import type { ContentRecommendationItem } from '../../../types/content'

/**
 * 详情页「相关推荐」：看过这部的人还看了什么、标签相近的、同一作者的，按这部作品排好、游客也能看。
 * 登录且开着个性化推荐的人，服务端会去掉他说过不感兴趣的作品与作者。
 *
 *   GET /api/v1/recommendations/related/{articleId}?size=8  -> 与首页信息流同一套卡片；这部作品本身看不到时为空
 */
export const RELATED_CONTENT_MAX_SIZE = 20
/** 详情页「更多内容」一次给几部。 */
const DETAIL_PAGE_SIZE = 8

export interface RelatedContentRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
  locale?: string
}

export async function fetchRelatedContent(
  articleId: ApiId,
  request: { size?: number } = {},
  options: RelatedContentRequestOptions = {}
): Promise<ContentFeedItem[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const size = request.size === undefined ? undefined : Math.min(RELATED_CONTENT_MAX_SIZE, Math.max(1, Math.floor(request.size)))
  const items = await unwrap(
    () => fetcher<ApiFeedItem[]>(
      `/api/v1/recommendations/related/${encodeURIComponent(normalizeId(articleId, 'article id'))}`,
      buildOptions({ apiBase: options.apiBase, query: { size }, signal: options.signal })
    ),
    'api.recommendation.fetchRelatedContent'
  )
  return (items ?? []).map(mapContentFeedItem)
}

/**
 * 详情页「更多内容」的卡片（封面 + 标题 + 作者）。五类详情页共用这一份、与当前作品的类型无关：
 * 相关推荐本来就跨类型（看过这部视频的人也看了哪些音乐），同类型靠服务端排序时的加分往前放。
 */
export async function fetchRelatedRecommendations(
  articleId: ApiId,
  options: RelatedContentRequestOptions = {}
): Promise<ContentRecommendationItem[]> {
  const items = await fetchRelatedContent(articleId, { size: DETAIL_PAGE_SIZE }, options)
  return items
    .map(item => mapContentToRecommendation(item, options.locale))
    .filter((item): item is ContentRecommendationItem => item !== null)
}
