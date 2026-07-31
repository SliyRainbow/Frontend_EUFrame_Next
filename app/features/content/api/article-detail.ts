import { ApiError, unwrap, type ApiResult } from '../../../services/http'

export interface ArticleCommentView {
  id: string
  userId: string
  author: string
  avatarUrl: string
  content: string
  postedAt: string
  likes: number
  isLiked: boolean
  children?: ArticleCommentView[]
  replyToUser?: string
  replyToUserId?: string
}

export interface ArticleAuthorView {
  id: string
  nickname: string
  level: number
  bio: string
  avatarUrl: string
  coverUrl: string
  followed: boolean
  stats: Array<{ key?: string; label: string; value: string }>
}

export interface ArticleActionView {
  key: string
  label: string
  icon: string
  count?: string
  countable?: boolean
  toggle?: boolean
}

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

export async function unwrapArticleResult<T>(promise: Promise<ApiResult<T>>, fallbackMessage: string): Promise<T> {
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
