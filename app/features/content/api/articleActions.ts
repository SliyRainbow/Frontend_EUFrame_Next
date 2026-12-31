import { buildOptions, getDefaultFetcher, unwrap } from '../../../services/http'
import type { FetchArticleDetailOptions } from './articleDetail'
import type { ArticleCommentView } from '../model/articleView'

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
  authorLevel?: number | null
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
  /** 是否进入待人工审核状态 */
  pending?: boolean
  /** 是否被作品作者置顶（仅根评论） */
  pinned?: boolean
  /** 最近一次编辑时间 */
  editedAt?: string | null
  children: ApiCommentView[]
  childCount?: number
}

interface ApiCommentPage {
  items: ApiCommentView[]
  nextCursor: string | null
  hasMore: boolean
}

function requestOptions(input: ArticleInteractionOptions, method?: string, body?: unknown) {
  return buildOptions({ apiBase: input.apiBase, token: input.authToken, signal: input.signal, method, body })
}

function mapComment(comment: ApiCommentView): ArticleCommentView {
  return {
    id: String(comment.id),
    userId: String(comment.userId),
    author: comment.author?.trim() || '',
    avatarUrl: comment.avatarUrl ?? '',
    ...(typeof comment.authorLevel === 'number' ? { authorLevel: comment.authorLevel } : {}),
    content: comment.content ?? '',
    // 空串表示这是条纯文本老评论，交给展示层按 content 渲染
    ...(comment.contentHtml ? { contentHtml: comment.contentHtml } : {}),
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
    ...(comment.pending ? { pending: true } : {}),
    ...(comment.pinned ? { pinned: true } : {}),
    ...(comment.editedAt ? { editedAt: comment.editedAt } : {}),
    children: (comment.children ?? []).map(mapComment),
    childCount: Math.max(0, comment.childCount ?? comment.children?.length ?? 0),
    childCursor: comment.children?.at(-1)?.id == null ? null : String(comment.children.at(-1)!.id)
  }
}

export async function fetchArticleActionStatus(
  articleId: string,
  input: ArticleInteractionOptions = {}
): Promise<ArticleActionStatus> {
  const fetcher = input.fetcher ?? getDefaultFetcher()
  const [interaction, collection] = await Promise.all([
    unwrap(() => fetcher<{ liked?: boolean }>(
      `/api/v1/interaction/articles/${encodeURIComponent(articleId)}/status`,
      requestOptions(input)
    ), 'api.interaction.fetchLikeStatus'),
    unwrap(() => fetcher<{ collected?: boolean }>(
      `/api/v1/collections/articles/${encodeURIComponent(articleId)}/status`,
      requestOptions(input)
    ), 'api.interaction.fetchCollectionStatus')
  ])
  return { liked: Boolean(interaction?.liked), collected: Boolean(collection?.collected) }
}

export async function setArticleLike(
  articleId: string,
  input: ArticleInteractionOptions = {},
  active = true
): Promise<boolean> {
  const fetcher = input.fetcher ?? getDefaultFetcher()
  return unwrap(() => fetcher<boolean>(
    `/api/v1/interaction/articles/${encodeURIComponent(articleId)}/reactions/like`,
    requestOptions(input, active ? 'PUT' : 'DELETE')
  ), active ? 'api.interaction.likeArticle' : 'api.interaction.unlikeArticle')
}

export async function setArticleCollected(
  articleId: string,
  input: ArticleInteractionOptions = {},
  active = true
): Promise<boolean> {
  const fetcher = input.fetcher ?? getDefaultFetcher()
  return unwrap(() => fetcher<boolean>(
    `/api/v1/collections/default/articles/${encodeURIComponent(articleId)}`,
    requestOptions(input, active ? 'PUT' : 'DELETE')
  ), active ? 'api.interaction.collectArticle' : 'api.interaction.uncollectArticle')
}

export type ArticleCommentSort = 'hot' | 'latest'

export async function fetchArticleComments(
  articleId: string,
  input: ArticleInteractionOptions & { cursor?: string | null, size?: number, sort?: ArticleCommentSort } = {}
): Promise<{ items: ArticleCommentView[], nextCursor: string | null, hasMore: boolean }> {
  const fetcher = input.fetcher ?? getDefaultFetcher()
  const query = new URLSearchParams({ size: String(Math.max(1, Math.min(input.size ?? 20, 50))) })
  if (input.cursor) query.set('cursor', input.cursor)
  if (input.sort) query.set('sort', input.sort)
  const page = await unwrap(() => fetcher<ApiCommentPage>(
    `/api/v1/interaction/articles/${encodeURIComponent(articleId)}/comments?${query}`,
    requestOptions(input)
  ), 'api.interaction.comments')
  return {
    items: (page?.items ?? []).map(mapComment),
    nextCursor: page?.nextCursor ?? null,
    hasMore: Boolean(page?.hasMore)
  }
}

/** 定位通知指定的评论；仅返回主评论、回复预览及目标回复。 */
export async function fetchArticleCommentThread(articleId: string, commentId: string,
  input: ArticleInteractionOptions = {}): Promise<ArticleCommentView> {
  const fetcher = input.fetcher ?? getDefaultFetcher()
  const root = mapComment(await unwrap(() => fetcher<ApiCommentView>(
    `/api/v1/interaction/articles/${encodeURIComponent(articleId)}/comments/${encodeURIComponent(commentId)}/thread`,
    requestOptions(input)
  ), 'api.interaction.comments'))
  root.childCursor = root.children?.slice(0, 3).at(-1)?.id ?? null
  return root
}

/** 按主评论读取有界的回复页，游标为已经展示的最后一条回复 ID。 */
export async function fetchArticleCommentReplies(
  articleId: string,
  rootId: string,
  input: ArticleInteractionOptions & { cursor?: string | null, size?: number } = {}
): Promise<{ items: ArticleCommentView[], nextCursor: string | null, hasMore: boolean }> {
  const fetcher = input.fetcher ?? getDefaultFetcher()
  const query = new URLSearchParams({ size: String(Math.max(1, Math.min(input.size ?? 20, 50))) })
  if (input.cursor) query.set('cursor', input.cursor)
  const page = await unwrap(() => fetcher<ApiCommentPage>(
    `/api/v1/interaction/articles/${encodeURIComponent(articleId)}/comments/${encodeURIComponent(rootId)}/replies?${query}`,
    requestOptions(input)
  ), 'api.interaction.comments')
  return { items: (page?.items ?? []).map(mapComment), nextCursor: page?.nextCursor ?? null, hasMore: Boolean(page?.hasMore) }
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
  const fetcher = input.fetcher ?? getDefaultFetcher()
  const comment = await unwrap(() => fetcher<ApiCommentView>(
    `/api/v1/interaction/articles/${encodeURIComponent(articleId)}/comments`,
    requestOptions(input, 'POST', {
      content: payload.content,
      // Snowflake/BIGINT identifiers can exceed Number.MAX_SAFE_INTEGER. Jackson accepts
      // their decimal string representation for Long, so keep the exact value on the wire.
      ...(payload.parentId ? { parentId: payload.parentId } : {}),
      ...(payload.replyToUserId ? { replyToUserId: payload.replyToUserId } : {}),
      ...(payload.mentionUserIds?.length ? { mentionUserIds: payload.mentionUserIds } : {})
    })
  ), 'api.interaction.postComment')
  return mapComment(comment)
}

export async function setCommentLike(
  articleId: string,
  commentId: string,
  active: boolean,
  input: ArticleInteractionOptions = {}
): Promise<boolean> {
  const fetcher = input.fetcher ?? getDefaultFetcher()
  return unwrap(() => fetcher<boolean>(
    `/api/v1/interaction/articles/${encodeURIComponent(articleId)}/comments/${encodeURIComponent(commentId)}/reactions/like`,
    requestOptions(input, active ? 'PUT' : 'DELETE')
  ), active ? 'api.interaction.likeComment' : 'api.interaction.unlikeComment')
}

export async function deleteArticleComment(
  articleId: string,
  commentId: string,
  input: ArticleInteractionOptions = {}
): Promise<number> {
  const fetcher = input.fetcher ?? getDefaultFetcher()
  const result = await unwrap(() => fetcher<{ deleted?: number }>(
    `/api/v1/interaction/articles/${encodeURIComponent(articleId)}/comments/${encodeURIComponent(commentId)}`,
    requestOptions(input, 'DELETE')
  ), 'api.interaction.deleteComment')
  return Math.max(0, Number(result?.deleted ?? 0) || 0)
}

export async function editArticleComment(
  articleId: string,
  commentId: string,
  content: string,
  input: ArticleInteractionOptions = {}
): Promise<ArticleCommentView> {
  const fetcher = input.fetcher ?? getDefaultFetcher()
  const comment = await unwrap(() => fetcher<ApiCommentView>(
    `/api/v1/interaction/articles/${encodeURIComponent(articleId)}/comments/${encodeURIComponent(commentId)}`,
    requestOptions(input, 'PATCH', { content })
  ), 'api.interaction.editComment')
  return mapComment(comment)
}

export async function pinArticleComment(
  articleId: string,
  commentId: string,
  input: ArticleInteractionOptions = {}
): Promise<ArticleCommentView> {
  const fetcher = input.fetcher ?? getDefaultFetcher()
  const comment = await unwrap(() => fetcher<ApiCommentView>(
    `/api/v1/interaction/articles/${encodeURIComponent(articleId)}/comments/${encodeURIComponent(commentId)}/pin`,
    requestOptions(input, 'PUT')
  ), 'api.interaction.pinComment')
  return mapComment(comment)
}

export async function unpinArticleComment(
  articleId: string,
  commentId: string,
  input: ArticleInteractionOptions = {}
): Promise<ArticleCommentView> {
  const fetcher = input.fetcher ?? getDefaultFetcher()
  const comment = await unwrap(() => fetcher<ApiCommentView>(
    `/api/v1/interaction/articles/${encodeURIComponent(articleId)}/comments/${encodeURIComponent(commentId)}/pin`,
    requestOptions(input, 'DELETE')
  ), 'api.interaction.unpinComment')
  return mapComment(comment)
}
