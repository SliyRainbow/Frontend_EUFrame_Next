import {
  getArticleDetailFetcher,
  articleRequestOptions,
  unwrapArticleResult,
  type FetchArticleDetailOptions,
  type ArticleCommentView
} from './article-detail'
import { sanitizeRichText } from '../presentation/rich-text-sanitizer'
export interface ArticleActionStatus {
  liked: boolean
  collected: boolean
}

export type ArticleInteractionOptions = FetchArticleDetailOptions

interface ApiCommentView {
  id: string | number
  userId: string | number
  author: string
  avatarUrl: string | null
  content: string
  contentHtml?: string
  createdAt: string
  likes: number
  liked: boolean
  replyToUserId: string | number | null
  replyToUser: string | null
  mentions?: Array<{ userId: string | number, displayName: string }>
  /** 评论者账号已被封禁：content / contentHtml 已是空串、mentions 为空 */
  authorBanned?: boolean
  /** 老站游客写的：author 是他当时填的昵称 */
  authorGuest?: boolean
  /** 回复的是老站游客：replyToUser 是那位游客的昵称 */
  replyToGuest?: boolean
  children: ApiCommentView[]
}

interface ApiCommentPage {
  items: ApiCommentView[]
  nextCursor: string | null
  hasMore: boolean
}

type RequestOptions = ReturnType<typeof articleRequestOptions> & { method?: string; body?: unknown }

function requestOptions(input: ArticleInteractionOptions, method?: string, body?: unknown): RequestOptions {
  const options: RequestOptions = {
    ...articleRequestOptions(input.apiBase, input.authToken, input.signal),
    ...(method ? { method } : {}),
    ...(body === undefined ? {} : { body })
  }
  // articleRequestOptions predates the shared HTTP helper.  Cookie-authenticated
  // writes still need the same CSRF intent header as every other REST client.
  if (method && !['GET', 'HEAD', 'OPTIONS', 'TRACE'].includes(method.toUpperCase())) {
    options.headers = { ...options.headers, 'X-EUFrame-CSRF': '1' }
  }
  return options
}

function mapComment(comment: ApiCommentView): ArticleCommentView {
  return {
    id: String(comment.id),
    userId: String(comment.userId),
    author: comment.author?.trim() || `用户${comment.userId}`,
    avatarUrl: comment.avatarUrl ?? '',
    content: comment.content ?? '',
    // 空串表示这是条纯文本老评论，交给展示层按 content 渲染
    ...(comment.contentHtml ? { contentHtml: sanitizeRichText(comment.contentHtml, { renderSmilies: true }) } : {}),
    postedAt: (comment.createdAt ?? '').replace('T', ' ').slice(0, 16),
    likes: Math.max(0, Number(comment.likes) || 0),
    isLiked: Boolean(comment.liked),
    ...(comment.replyToUserId == null ? {} : { replyToUserId: String(comment.replyToUserId) }),
    ...(comment.replyToUser ? { replyToUser: comment.replyToUser } : {}),
    // 服务端给出的权威提及名单；渲染时据此把正文里的 "@昵称" 高亮成主页链接
    mentions: (comment.mentions ?? [])
      .filter(mention => mention?.userId != null && mention.displayName)
      .map(mention => ({ id: String(mention.userId), label: mention.displayName })),
    // 作品评论没有特权视角：作者被封禁就对所有人屏蔽
    ...(comment.authorBanned ? { authorBanned: true, contentMasked: true } : {}),
    ...(comment.authorGuest ? { authorGuest: true } : {}),
    ...(comment.replyToGuest ? { replyToGuest: true } : {}),
    children: (comment.children ?? []).map(mapComment)
  }
}

export async function fetchArticleActionStatus(
  articleId: string,
  input: ArticleInteractionOptions = {}
): Promise<ArticleActionStatus> {
  const fetcher = input.fetcher ?? getArticleDetailFetcher()
  const [interaction, collection] = await Promise.all([
    unwrapArticleResult(() => fetcher<{ liked?: boolean }>(
      `/api/interaction/articles/${encodeURIComponent(articleId)}/status`,
      requestOptions(input)
    ), '获取点赞状态失败'),
    unwrapArticleResult(() => fetcher<{ collected?: boolean }>(
      `/api/collections/articles/${encodeURIComponent(articleId)}/status`,
      requestOptions(input)
    ), '获取收藏状态失败')
  ])
  return { liked: Boolean(interaction?.liked), collected: Boolean(collection?.collected) }
}

export async function setArticleLike(
  articleId: string,
  input: ArticleInteractionOptions = {},
  active = true
): Promise<boolean> {
  const fetcher = input.fetcher ?? getArticleDetailFetcher()
  return unwrapArticleResult(() => fetcher<boolean>(
    `/api/interaction/articles/${encodeURIComponent(articleId)}/reactions/like`,
    requestOptions(input, active ? 'PUT' : 'DELETE')
  ), active ? '点赞失败' : '取消点赞失败')
}

export async function setArticleCollected(
  articleId: string,
  input: ArticleInteractionOptions = {},
  active = true
): Promise<boolean> {
  const fetcher = input.fetcher ?? getArticleDetailFetcher()
  return unwrapArticleResult(() => fetcher<boolean>(
    `/api/collections/default/articles/${encodeURIComponent(articleId)}`,
    requestOptions(input, active ? 'PUT' : 'DELETE')
  ), active ? '收藏失败' : '取消收藏失败')
}

export type ArticleCommentSort = 'hot' | 'latest'

export async function fetchArticleComments(
  articleId: string,
  input: ArticleInteractionOptions & { cursor?: string | null; size?: number; sort?: ArticleCommentSort } = {}
): Promise<{ items: ArticleCommentView[]; nextCursor: string | null; hasMore: boolean }> {
  const fetcher = input.fetcher ?? getArticleDetailFetcher()
  const query = new URLSearchParams({ size: String(Math.max(1, Math.min(input.size ?? 20, 50))) })
  if (input.cursor) query.set('cursor', input.cursor)
  if (input.sort) query.set('sort', input.sort)
  const page = await unwrapArticleResult(() => fetcher<ApiCommentPage>(
    `/api/interaction/articles/${encodeURIComponent(articleId)}/comments?${query}`,
    requestOptions(input)
  ), '评论加载失败')
  return {
    items: (page?.items ?? []).map(mapComment),
    nextCursor: page?.nextCursor ?? null,
    hasMore: Boolean(page?.hasMore)
  }
}

/** content 是富文本（与论坛回复同形态），服务端净化后入库并派生纯文本投影。 */
export async function postArticleComment(
  articleId: string,
  payload: {
    content: string
    parentId?: string | null
    replyToUserId?: string | null
    /** 正文里 "@昵称" 对应的用户 id；服务端会去重、剔除自己并校验存在性 */
    mentionUserIds?: string[]
  },
  input: ArticleInteractionOptions = {}
): Promise<ArticleCommentView> {
  const fetcher = input.fetcher ?? getArticleDetailFetcher()
  const comment = await unwrapArticleResult(() => fetcher<ApiCommentView>(
    `/api/interaction/articles/${encodeURIComponent(articleId)}/comments`,
    requestOptions(input, 'POST', {
      content: payload.content,
      // Snowflake/BIGINT identifiers can exceed Number.MAX_SAFE_INTEGER. Jackson accepts
      // their decimal string representation for Long, so keep the exact value on the wire.
      ...(payload.parentId ? { parentId: payload.parentId } : {}),
      ...(payload.replyToUserId ? { replyToUserId: payload.replyToUserId } : {}),
      ...(payload.mentionUserIds?.length ? { mentionUserIds: payload.mentionUserIds } : {})
    })
  ), '评论发布失败')
  return mapComment(comment)
}

export async function setCommentLike(
  articleId: string,
  commentId: string,
  active: boolean,
  input: ArticleInteractionOptions = {}
): Promise<boolean> {
  const fetcher = input.fetcher ?? getArticleDetailFetcher()
  return unwrapArticleResult(() => fetcher<boolean>(
    `/api/interaction/articles/${encodeURIComponent(articleId)}/comments/${encodeURIComponent(commentId)}/reactions/like`,
    requestOptions(input, active ? 'PUT' : 'DELETE')
  ), active ? '评论点赞失败' : '取消评论点赞失败')
}
