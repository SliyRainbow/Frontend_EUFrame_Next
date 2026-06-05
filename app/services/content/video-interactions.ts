/**
 * 视频详情页交互 REST 包装：点赞 / 收藏 / 状态 / 发评论 / 关注作者。
 *
 * 与 video-detail.ts 同样的契约：返回 ApiResult<T>，失败抛出携带 message 的 Error。
 * 后端契约（参考 ResourceController + UserController）：
 *   GET  /api/content/resources/{id}/status     -> { liked, collected }    (匿名返回 false/false)
 *   POST /api/content/resources/{id}/like       -> boolean                 (toggle, true=已点赞)
 *   POST /api/content/resources/{id}/collect    -> boolean                 (toggle, true=已收藏)
 *   POST /api/content/resources/{id}/comments   -> Comment                 (发评论 / 回复)
 *   POST /api/users/{authorId}/follow           -> string                  (toggle 关注作者)
 */
import {
  buildComment,
  type BackendComment,
  type VideoCommentDTO,
  type VideoDetailFetchOptions,
  type VideoDetailFetcher
} from './video-detail'
import type { ApiResult } from './resource-feed'

function getDefaultFetcher(): VideoDetailFetcher {
  const fetcher = (globalThis as { $fetch?: VideoDetailFetcher }).$fetch
  if (!fetcher) {
    throw new Error('Nuxt $fetch is not available')
  }
  return fetcher
}

function buildAuthHeaders(token?: string): Record<string, string> | undefined {
  if (!token) return undefined
  return { Authorization: token.startsWith('Bearer ') ? token : `Bearer ${token}` }
}

function buildOptions(apiBase: string | undefined, token: string | undefined, body?: unknown, method?: string): VideoDetailFetchOptions & { method?: string; body?: unknown; credentials?: 'omit' | 'same-origin' | 'include' } {
  const headers = buildAuthHeaders(token)
  const opts: VideoDetailFetchOptions & { method?: string; body?: unknown; credentials?: 'omit' | 'same-origin' | 'include' } = {
    // cookie 鉴权统一带 cookie：让浏览器把 euframe_token 自动带到后端
    credentials: 'include'
  }
  if (apiBase) opts.baseURL = apiBase
  if (headers) opts.headers = headers
  if (method) opts.method = method
  if (body !== undefined) opts.body = body
  return opts
}

async function unwrap<T>(promise: Promise<ApiResult<T>>, fallbackMessage: string): Promise<T> {
  const result = await promise
  if (result.code !== 200) throw new Error(result.message || fallbackMessage)
  return result.data
}

export interface VideoActionStatus {
  liked: boolean
  collected: boolean
}

export interface InteractionOptions {
  apiBase?: string
  authToken?: string
  fetcher?: VideoDetailFetcher
}

export interface PostCommentPayload {
  content: string
  parentId?: number | null
  replyToUserId?: number | null
}

export async function fetchVideoActionStatus(id: string, options: InteractionOptions = {}): Promise<VideoActionStatus> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const data = await unwrap(
    fetcher<{ liked?: boolean; collected?: boolean }>(
      `/api/content/resources/${encodeURIComponent(id)}/status`,
      buildOptions(options.apiBase, options.authToken)
    ),
    '获取交互状态失败'
  )
  return {
    liked: Boolean(data?.liked),
    collected: Boolean(data?.collected)
  }
}

export async function toggleVideoLike(id: string, options: InteractionOptions = {}): Promise<boolean> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<boolean>(
      `/api/content/resources/${encodeURIComponent(id)}/like`,
      buildOptions(options.apiBase, options.authToken, undefined, 'POST')
    ),
    '点赞失败'
  )
}

export async function toggleVideoCollect(id: string, options: InteractionOptions = {}): Promise<boolean> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<boolean>(
      `/api/content/resources/${encodeURIComponent(id)}/collect`,
      buildOptions(options.apiBase, options.authToken, undefined, 'POST')
    ),
    '收藏失败'
  )
}

export async function postVideoComment(id: string, payload: PostCommentPayload, options: InteractionOptions = {}): Promise<VideoCommentDTO> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const body: Record<string, unknown> = { content: payload.content }
  if (payload.parentId != null) body.parentId = payload.parentId
  if (payload.replyToUserId != null) body.replyToUserId = payload.replyToUserId
  const comment = await unwrap(
    fetcher<BackendComment>(
      `/api/content/resources/${encodeURIComponent(id)}/comments`,
      buildOptions(options.apiBase, options.authToken, body, 'POST')
    ),
    '评论发布失败'
  )
  return buildComment(comment)
}

export interface FollowAuthorOptions extends InteractionOptions {}

export async function toggleAuthorFollow(authorId: string, options: FollowAuthorOptions = {}): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    fetcher<string>(
      `/api/users/${encodeURIComponent(authorId)}/follow`,
      buildOptions(options.apiBase, options.authToken, undefined, 'POST')
    ),
    '关注操作失败'
  )
}

/**
 * 切换评论点赞：返回操作后的状态（true=已点赞 / false=已取消）。
 */
export async function toggleCommentLike(resourceId: string, commentId: string, options: InteractionOptions = {}): Promise<boolean> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<boolean>(
      `/api/content/resources/${encodeURIComponent(resourceId)}/comments/${encodeURIComponent(commentId)}/like`,
      buildOptions(options.apiBase, options.authToken, undefined, 'POST')
    ),
    '评论点赞失败'
  )
}

/**
 * 加载更多评论（分页）。返回该页的评论列表 + 是否还有下一页。
 * 后端返回 Spring Data Page；前端只关心 content + last/totalPages。
 */
export interface CommentsPageResult {
  items: VideoCommentDTO[]
  hasMore: boolean
  totalPages: number
  currentPage: number
}

interface BackendSpringPage<T> {
  content: T[]
  totalPages: number
  number: number  // 0-indexed
  last: boolean
  empty: boolean
}

export async function fetchCommentsPage(resourceId: string, page: number, options: InteractionOptions & { size?: number } = {}): Promise<CommentsPageResult> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const size = options.size ?? 20
  const url = `/api/content/resources/${encodeURIComponent(resourceId)}/comments/page?page=${page}&size=${size}`
  const result = await unwrap(
    fetcher<BackendSpringPage<BackendComment>>(url, buildOptions(options.apiBase, options.authToken)),
    '评论加载失败'
  )
  return {
    items: (result.content ?? []).map(buildComment),
    hasMore: !result.last,
    totalPages: result.totalPages ?? 0,
    currentPage: (result.number ?? 0) + 1
  }
}
