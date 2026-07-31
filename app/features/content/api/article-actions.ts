import {
  getArticleDetailFetcher,
  articleRequestOptions,
  unwrapArticleResult,
  type FetchArticleDetailOptions,
  type ArticleCommentView
} from './article-detail'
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
  createdAt: string
  likes: number
  liked: boolean
  replyToUserId: string | number | null
  replyToUser: string | null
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
    postedAt: (comment.createdAt ?? '').replace('T', ' ').slice(0, 16),
    likes: Math.max(0, Number(comment.likes) || 0),
    isLiked: Boolean(comment.liked),
    ...(comment.replyToUserId == null ? {} : { replyToUserId: String(comment.replyToUserId) }),
    ...(comment.replyToUser ? { replyToUser: comment.replyToUser } : {}),
    children: (comment.children ?? []).map(mapComment)
  }
}

export async function fetchArticleActionStatus(
  articleId: string,
  input: ArticleInteractionOptions = {}
): Promise<ArticleActionStatus> {
  const fetcher = input.fetcher ?? getArticleDetailFetcher()
  const [interaction, collection] = await Promise.all([
    unwrapArticleResult(fetcher<{ liked?: boolean }>(
      `/api/interaction/articles/${encodeURIComponent(articleId)}/status`,
      requestOptions(input)
    ), '获取点赞状态失败'),
    unwrapArticleResult(fetcher<{ collected?: boolean }>(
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
  return unwrapArticleResult(fetcher<boolean>(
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
  return unwrapArticleResult(fetcher<boolean>(
    `/api/collections/default/articles/${encodeURIComponent(articleId)}`,
    requestOptions(input, active ? 'PUT' : 'DELETE')
  ), active ? '收藏失败' : '取消收藏失败')
}

export async function fetchArticleComments(
  articleId: string,
  input: ArticleInteractionOptions & { cursor?: string | null; size?: number } = {}
): Promise<{ items: ArticleCommentView[]; nextCursor: string | null; hasMore: boolean }> {
  const fetcher = input.fetcher ?? getArticleDetailFetcher()
  const query = new URLSearchParams({ size: String(Math.max(1, Math.min(input.size ?? 20, 50))) })
  if (input.cursor) query.set('cursor', input.cursor)
  const page = await unwrapArticleResult(fetcher<ApiCommentPage>(
    `/api/interaction/articles/${encodeURIComponent(articleId)}/comments?${query}`,
    requestOptions(input)
  ), '评论加载失败')
  return {
    items: (page?.items ?? []).map(mapComment),
    nextCursor: page?.nextCursor ?? null,
    hasMore: Boolean(page?.hasMore)
  }
}

export async function postArticleComment(
  articleId: string,
  payload: { content: string; parentId?: string | null; replyToUserId?: string | null },
  input: ArticleInteractionOptions = {}
): Promise<ArticleCommentView> {
  const fetcher = input.fetcher ?? getArticleDetailFetcher()
  const comment = await unwrapArticleResult(fetcher<ApiCommentView>(
    `/api/interaction/articles/${encodeURIComponent(articleId)}/comments`,
    requestOptions(input, 'POST', {
      content: payload.content,
      // Snowflake/BIGINT identifiers can exceed Number.MAX_SAFE_INTEGER. Jackson accepts
      // their decimal string representation for Long, so keep the exact value on the wire.
      ...(payload.parentId ? { parentId: payload.parentId } : {}),
      ...(payload.replyToUserId ? { replyToUserId: payload.replyToUserId } : {})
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
  return unwrapArticleResult(fetcher<boolean>(
    `/api/interaction/articles/${encodeURIComponent(articleId)}/comments/${encodeURIComponent(commentId)}/reactions/like`,
    requestOptions(input, active ? 'PUT' : 'DELETE')
  ), active ? '评论点赞失败' : '取消评论点赞失败')
}
