import { ApiError, type Fetcher } from '../../../services/http'
import { ApiProblemCode } from '../../../services/api-problem-code'
// 展示模型住在 model 层（内层）；这里再导出，既有调用点无需改动。
export type { ArticleActionView, ArticleAuthorView, ArticleCommentView } from '../model/article-view'

export type ArticleDetailFetcher = Fetcher

export function isArticleLoginRequired(error: unknown): boolean {
  if (error instanceof ApiError) return error.status === 401
  if (!error || typeof error !== 'object') return false
  const candidate = error as { statusCode?: number; status?: number; data?: { status?: number } }
  return candidate.statusCode === 401 || candidate.status === 401 || candidate.data?.status === 401
}

export interface FetchArticleDetailOptions {
  apiBase?: string
  authToken?: string
  fetcher?: ArticleDetailFetcher
  signal?: AbortSignal
}

export function isArticleNotFoundError(error: unknown): boolean {
  if (error instanceof ApiError) return error.status === 404
  if (!error || typeof error !== 'object') return false
  const candidate = error as { statusCode?: unknown; status?: unknown; response?: { status?: unknown; statusCode?: unknown } }
  return candidate.statusCode === 404
    || candidate.status === 404
    || candidate.response?.status === 404
    || candidate.response?.statusCode === 404
}

/** 与后端 ContentArticleController.RATING_RESTRICTED_CODE 对齐：分级受限（403 + 该业务码）。 */
export const ARTICLE_RATING_RESTRICTED_CODE = ApiProblemCode.RATING_RESTRICTED

/**
 * 分级受限判定。要覆盖三种形态：
 * 1. unwrap 产出的 ApiError（使用问题详情的业务码）；
 * 2. 未经 unwrap 的原始 FetchError（ofetch 把解析后的 body 挂在 err.data）；
 * 3. SSR 期在 useAsyncData 里 rethrow 的 createError —— Nuxt 跨 hydration 序列化
 *    只保留 statusCode/message/data，业务码必须塞进 data 才能在客户端读回。
 */
export function isArticleRatingRestrictedError(error: unknown): boolean {
  if (error instanceof ApiError) return error.code === ARTICLE_RATING_RESTRICTED_CODE
  if (!error || typeof error !== 'object') return false
  const candidate = error as { code?: unknown; data?: { code?: unknown } | null }
  return candidate.code === ARTICLE_RATING_RESTRICTED_CODE
    || candidate.data?.code === ARTICLE_RATING_RESTRICTED_CODE
}

/** 给 useAsyncData 的 catch 用：把分级受限转成可跨 SSR 序列化的 NuxtError 载荷。 */
export function ratingRestrictedErrorPayload(message: string) {
  return { statusCode: 403, message, data: { code: ARTICLE_RATING_RESTRICTED_CODE } }
}
