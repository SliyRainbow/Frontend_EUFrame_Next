import { ApiError, unwrap, type ApiResult } from '../../../services/http'
import { ApiBusinessCode } from '../../../services/api-business-code'
// 展示模型住在 model 层（内层）；这里再导出，既有调用点无需改动。
export type { ArticleActionView, ArticleAuthorView, ArticleCommentView } from '../model/article-view'

export interface ArticleDetailFetchOptions {
  baseURL?: string
  headers?: Record<string, string>
  credentials?: 'omit' | 'same-origin' | 'include'
  signal?: AbortSignal
}

export type ArticleDetailFetcher = <T>(url: string, options?: ArticleDetailFetchOptions) => Promise<ApiResult<T>>

export interface FetchArticleDetailOptions {
  apiBase?: string
  authToken?: string
  fetcher?: ArticleDetailFetcher
  signal?: AbortSignal
}

export function getArticleDetailFetcher(): ArticleDetailFetcher {
  const fetcher = (globalThis as { $fetch?: ArticleDetailFetcher }).$fetch
  if (!fetcher) throw new Error('Nuxt $fetch is not available')
  return fetcher
}

export function articleRequestOptions(
  apiBase?: string,
  authToken?: string,
  signal?: AbortSignal
): ArticleDetailFetchOptions {
  const options: ArticleDetailFetchOptions = { credentials: 'include' }
  if (apiBase) options.baseURL = apiBase
  if (authToken) options.headers = { Authorization: authToken.startsWith('Bearer ') ? authToken : `Bearer ${authToken}` }
  if (signal) options.signal = signal
  return options
}

export async function unwrapArticleResult<T>(promise: Promise<ApiResult<T>> | (() => Promise<ApiResult<T>>), fallbackMessage: string): Promise<T> {
  return unwrap(promise, fallbackMessage)
}

export function isArticleNotFoundError(error: unknown): boolean {
  if (error instanceof ApiError) return error.code === 404
  if (!error || typeof error !== 'object') return false
  const candidate = error as { statusCode?: unknown; status?: unknown; response?: { status?: unknown; statusCode?: unknown } }
  return candidate.statusCode === 404
    || candidate.status === 404
    || candidate.response?.status === 404
    || candidate.response?.statusCode === 404
}

/** 与后端 ContentArticleController.RATING_RESTRICTED_CODE 对齐：分级受限（403 + 该业务码）。 */
export const ARTICLE_RATING_RESTRICTED_CODE = ApiBusinessCode.RATING_RESTRICTED

/**
 * 分级受限判定。要覆盖三种形态：
 * 1. unwrap 产出的 ApiError（业务码已从 Result 信封提取）；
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
