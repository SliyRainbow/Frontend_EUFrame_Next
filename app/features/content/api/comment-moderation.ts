/**
 * 后台评论管理接口。编辑与管理员可用。
 *
 * 后端契约（euframe-admin AdminCommentController）：
 *   GET  /api/v1/admin/comments?keyword&articleId&userId&status=visible|pending|deleted&page&size  最新的在前
 *   POST /api/v1/admin/comments/{id}/approve  审核通过待审评论；返回 { articleId, commentId }
 *   POST /api/v1/admin/comments/{id}/delete   { reason }  删根评论连同回复；返回 { articleId, deletedCount }
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher, type SpringPage } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import type { CommentApproval, CommentDeletion, CommentModerationQuery, ModerationComment } from '../model/comment-moderation'

const BASE_PATH = '/api/v1/admin/comments'

export interface CommentModerationApiOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

type ModerationReplyContextWire = {
  parentId: ApiId
  parentAuthorName?: string | null
  parentExcerpt?: string | null
  parentDeleted?: boolean
  replyToAuthorName?: string | null
}

type ModerationCommentWire = Omit<ModerationComment, 'id' | 'articleId' | 'authorId' | 'parentId' | 'deletedBy' | 'replyContext'> & {
  id: ApiId
  articleId: ApiId
  authorId: ApiId
  parentId: ApiId | null
  replyContext?: ModerationReplyContextWire | null
  deletedBy: ApiId | null
}

function mapComment(wire: ModerationCommentWire): ModerationComment {
  return {
    ...wire,
    id: normalizeId(wire.id, 'comment id'),
    articleId: normalizeId(wire.articleId, 'comment article id'),
    articleTitle: wire.articleTitle ?? '',
    authorId: normalizeId(wire.authorId, 'comment author id'),
    authorAvatarUrl: wire.authorAvatarUrl ?? '',
    legacyGuest: wire.legacyGuest === true,
    parentId: wire.parentId == null ? null : normalizeId(wire.parentId, 'comment parent id'),
    replyContext: wire.replyContext
      ? {
          parentId: normalizeId(wire.replyContext.parentId, 'comment reply parent id'),
          parentAuthorName: wire.replyContext.parentAuthorName ?? '',
          parentExcerpt: wire.replyContext.parentExcerpt ?? '',
          parentDeleted: wire.replyContext.parentDeleted === true,
          replyToAuthorName: wire.replyContext.replyToAuthorName ?? null
        }
      : null,
    content: wire.content ?? '',
    deletedBy: wire.deletedBy == null ? null : normalizeId(wire.deletedBy, 'comment deleted by')
  }
}

export async function fetchModerationComments(
  query: CommentModerationQuery,
  options: CommentModerationApiOptions = {}
): Promise<SpringPage<ModerationComment>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<SpringPage<ModerationCommentWire>>(BASE_PATH, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: {
        status: query.status,
        keyword: query.keyword?.trim() || undefined,
        articleId: query.articleId || undefined,
        userId: query.userId || undefined,
        page: query.page,
        size: query.size
      }
    })),
    'api.admin.fetchAdminComments'
  )
  return { ...page, content: (page.content ?? []).map(mapComment) }
}

/** 原因必填：评论作者会在通知里看到它 */
export async function deleteModerationComment(
  commentId: ApiId,
  reason: string,
  options: CommentModerationApiOptions = {}
): Promise<CommentDeletion> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<{ articleId: ApiId, deletedCount: number }>(
      `${BASE_PATH}/${encodeURIComponent(normalizeId(commentId, 'comment id'))}/delete`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: { reason }, signal: options.signal })
    ),
    'api.admin.deleteAdminComment'
  )
  return { articleId: normalizeId(result.articleId, 'comment article id'), deletedCount: result.deletedCount }
}

/** 审核通过一条待审评论，使其公开展示并计入作品评论数 */
export async function approveModerationComment(
  commentId: ApiId,
  options: CommentModerationApiOptions = {}
): Promise<CommentApproval> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<{ articleId: ApiId, commentId: ApiId }>(
      `${BASE_PATH}/${encodeURIComponent(normalizeId(commentId, 'comment id'))}/approve`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })
    ),
    'api.admin.approveAdminComment'
  )
  return {
    articleId: normalizeId(result.articleId, 'comment article id'),
    commentId: normalizeId(result.commentId, 'comment id')
  }
}
