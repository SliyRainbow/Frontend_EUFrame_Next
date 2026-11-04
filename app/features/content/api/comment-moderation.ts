/**
 * 后台评论管理接口。编辑与管理员可用。
 *
 * 后端契约（euframe-admin AdminCommentController）：
 *   GET  /api/admin/comments?keyword&articleId&userId&status=visible|deleted&page&size  最新的在前
 *   POST /api/admin/comments/{id}/delete   { reason }  删根评论连同回复；返回 { articleId, deletedCount }
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher, type SpringPage } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import type { CommentDeletion, CommentModerationQuery, ModerationComment } from '../model/comment-moderation'

const BASE_PATH = '/api/admin/comments'

export interface CommentModerationApiOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

type ModerationCommentWire = Omit<ModerationComment, 'id' | 'articleId' | 'authorId' | 'parentId' | 'deletedBy'> & {
  id: ApiId
  articleId: ApiId
  authorId: ApiId
  parentId: ApiId | null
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
