import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import type { ApiId } from '../../../utils/id'
import { mapContentFeedItem, type ApiFeedPage } from '../../content/api/content-feed'
import type { CursorPageDTO, ContentFeedType } from '../../content/model/content-feed'
import {
  isRecommendationReasonChannel,
  type RecommendationReason,
  type RecommendationReasonChannel,
  type RecommendedFeedItem
} from '../model/recommendation'

/**
 * 首页与分区推荐。分区和分类限制由服务端应用于候选查询，游客与关闭个性化的用户使用范围内热度排序。
 *
 * 返回的 seed 是这一串推荐的种子：记进列表快照，重新取第一页（失焦回来的重新验证）时带回去，
 * 拿到的还是同一串，不会在用户眼前突然换了一批。personalized 说明这一串是不是按他本人的兴趣排的，
 * 个性化结果附带推荐理由（reasons，按作品 id 对应）。反馈入口在全部内容列表中共用。
 */
interface ApiRecommendationPage extends ApiFeedPage {
  seed: number | null
  personalized: boolean
  reasons?: ApiRecommendationReason[]
}

interface ApiRecommendationReason {
  articleId: ApiId
  channel: string
  subject: string | null
}

export interface RecommendationRequest {
  type?: ContentFeedType
  category?: string
  cursor?: string
  size?: number
  /** 只在第一页传：换一换的种子，或重新验证时带回的会话种子 */
  seed?: number
}

export interface RecommendationRequestOptions {
  apiBase?: string
  /** 服务端渲染时传 useRequestFetch()：带上本次请求的登录态，首屏才是他自己的推荐 */
  fetcher?: Fetcher
  signal?: AbortSignal
}

export async function fetchRecommendations(
  request: RecommendationRequest = {},
  options: RecommendationRequestOptions = {}
): Promise<CursorPageDTO<RecommendedFeedItem>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<ApiRecommendationPage>('/api/recommendations', buildOptions({
      apiBase: options.apiBase,
      query: { cursor: request.cursor, size: request.size, seed: request.seed, type: request.type, category: request.category },
      signal: options.signal
    })),
    'api.recommendation.fetchRecommendations'
  )
  const reasons = reasonsByArticle(page?.reasons)
  return {
    items: (page?.items ?? []).map((raw): RecommendedFeedItem => {
      const item = mapContentFeedItem(raw)
      if (request.type && item.type !== request.type.toUpperCase()) {
        throw new Error('Recommendation response does not match the requested content type')
      }
      const reason = reasons.get(String(item.id))
      return reason ? { ...item, recommendationReason: reason } : item
    }),
    nextCursor: page?.nextCursor ?? null,
    hasMore: Boolean(page?.hasMore),
    size: page?.size ?? request.size ?? 20,
    seed: typeof page?.seed === 'number' && Number.isSafeInteger(page.seed) ? page.seed : null,
    personalized: page?.personalized === true
  }
}

/** 认不出的理由（服务端多了一路、前端还没跟上）不显示：卡片照常，只是少一行说明。 */
function reasonsByArticle(reasons: ApiRecommendationReason[] | undefined): Map<string, RecommendationReason> {
  const byArticle = new Map<string, RecommendationReason>()
  for (const reason of reasons ?? []) {
    if (!isRecommendationReasonChannel(reason.channel)) continue
    byArticle.set(String(reason.articleId), { channel: reason.channel, subject: reason.subject?.trim() || null })
  }
  return byArticle
}

/**
 * 他点开了个性化推荐里的一张卡片：线上指标（各路召回的点击率）。reason 是卡片上显示的那一路。
 * 服务端只认近期给他看过、还没点过的，其余静默忽略。
 */
export async function reportRecommendationClick(
  articleId: string,
  reason: RecommendationReasonChannel,
  options: RecommendationRequestOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<null>('/api/recommendations/clicks', buildOptions({
      apiBase: options.apiBase,
      method: 'POST',
      body: { articleId, reason }
    })),
    'api.recommendation.reportRecommendationClick',
    // 线上指标，尽力而为：报不上去不打扰他
    { silent: true }
  )
}
