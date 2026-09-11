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
  /** 论坛楼层号（文章评论不使用）；存在时在作者行渲染 "N 楼" 徽章 */
  floorNo?: number
  /** 论坛提问帖的已采纳标记（文章评论不使用） */
  accepted?: boolean
  /** 论坛版主标记的精彩回复（文章评论不使用） */
  highlighted?: boolean
  /** 论坛楼中楼总数（文章评论不使用）；大于 children.length 时渲染"展开全部"入口 */
  childCount?: number
  /**
   * 服务端净化后的富文本（论坛回复与文章评论共用）。
   * 存在时优先按富文本渲染，content 仍是纯文本兜底（纯文本老评论只有 content）。
   */
  contentHtml?: string
  /**
   * 被 @ 的用户（服务端权威名单）。文章评论是纯文本，正文里只有 "@昵称"，
   * 渲染时按这份名单把对应文本高亮成主页链接。
   */
  mentions?: Array<{ id: string, label: string }>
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
  /**
   * 反向动作。给出后这一项渲染成「正向按钮 · 计数 · 反向按钮」的投票组
   * （论坛的帖子评分就是加分/扣分这一对），计数取本项的 count。
   */
  down?: { key: string, label: string, icon: string }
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

/** 与后端 ContentArticleController.RATING_RESTRICTED_CODE 对齐：分级受限（403 + 该业务码）。 */
export const ARTICLE_RATING_RESTRICTED_CODE = 40331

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
