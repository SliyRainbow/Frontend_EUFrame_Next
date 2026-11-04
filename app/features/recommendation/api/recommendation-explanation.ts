import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import { mapContentTagRef, type ApiContentTagRef } from '../../content/api/content-tag-wire'
import type { InterestProfile, NotInterestedOptions } from '../model/recommendation'

/**
 * 推荐的可解释性，都是他本人的数据，要求登录。
 *
 *   GET /api/recommendations/interest-profile           -> { personalized, tags[] }  推荐依据的兴趣，按权重从高到低
 *   GET /api/recommendations/feedback-targets/{id}      -> { articleId, author, tags }  一张卡片的「不感兴趣」选项
 */
interface ApiInterestProfile {
  personalized: boolean
  tags: Array<{ id: ApiId, name: string, weight: number, declared: boolean, inferred: boolean }> | null
}

interface ApiFeedbackTargets {
  articleId: ApiId
  author: { id: ApiId, displayName: string } | null
  tags: ApiContentTagRef[] | null
}

export interface RecommendationExplanationRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
}

export async function fetchInterestProfile(options: RecommendationExplanationRequestOptions = {}): Promise<InterestProfile> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const profile = await unwrap(
    () => fetcher<ApiInterestProfile>('/api/recommendations/interest-profile', buildOptions({ apiBase: options.apiBase })),
    'api.recommendation.fetchInterestProfile'
  )
  return {
    // 读不到按「开着」理解：关掉时服务端明确给 false
    personalized: profile?.personalized !== false,
    tags: (profile?.tags ?? []).map(tag => ({
      ...mapContentTagRef(tag),
      weight: Math.min(1, Math.max(0, Number(tag.weight) || 0)),
      declared: tag.declared === true,
      inferred: tag.inferred === true
    }))
  }
}

/** @throws ApiError 作品不存在或他看不到（404） */
export async function fetchNotInterestedOptions(
  articleId: ApiId,
  options: RecommendationExplanationRequestOptions = {}
): Promise<NotInterestedOptions> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const id = normalizeId(articleId, 'article id')
  const targets = await unwrap(
    () => fetcher<ApiFeedbackTargets>(`/api/recommendations/feedback-targets/${encodeURIComponent(id)}`, buildOptions({
      apiBase: options.apiBase
    })),
    'api.recommendation.fetchNotInterestedOptions',
    // 指针移上去就预取：取不到只是菜单少几项，不为它弹错误
    { silent: true }
  )
  return {
    articleId: targets?.articleId === undefined ? id : normalizeId(targets.articleId, 'article id'),
    author: targets?.author
      ? { id: normalizeId(targets.author.id, 'author id'), name: targets.author.displayName }
      : null,
    tags: (targets?.tags ?? []).map(mapContentTagRef)
  }
}
