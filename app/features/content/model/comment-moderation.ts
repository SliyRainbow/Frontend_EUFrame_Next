/**
 * 后台评论管理：翻看全站作品下的评论，删除违规评论。
 *
 * 删除是软删除：读者看不到，作品评论数随之减少；删根评论会连同它下面的回复一起删。
 * 评论作者会在通知里看到删除原因，所以原因必填。删除信息（谁、何时、为什么）留在「已删除」里备查。
 */

/** 后台评论状态筛选：可见、待审核、已删除 */
export type CommentModerationStatus = 'visible' | 'pending' | 'deleted'

export const COMMENT_DELETE_REASON_MAX_LENGTH = 500

/** 删除原因的快捷填写，选中后仍可改写；作者看到的是最终的文字 */
export const COMMENT_DELETE_REASON_PRESETS = ['abuse', 'advertising', 'flooding', 'spoiler', 'illegal'] as const

export interface CommentReplyContext {
  parentId: string
  parentAuthorName: string
  parentExcerpt: string
  parentDeleted: boolean
  replyToAuthorName: string | null
}

export interface ModerationComment {
  id: string
  articleId: string
  articleTitle: string
  articleType: string
  authorId: string
  /** 老站游客的评论显示当时的署名 */
  authorName: string
  authorAvatarUrl: string
  /** 老站游客的评论：作者账号只是占位，没有可以查看或处置的真人账号 */
  legacyGuest: boolean
  /** 回复所挂的根评论；根评论为 null */
  parentId: string | null
  /** 二级回复关联的根楼层与被回复人上下文；根评论为 null */
  replyContext?: CommentReplyContext | null
  /** 根评论下仍可见的回复数 */
  replyCount: number
  content: string
  status: 'VISIBLE' | 'HIDDEN' | 'PENDING' | 'DELETED'
  likeCount: number
  createdAt: string
  deletedBy: string | null
  deletedByName: string | null
  deletedAt: string | null
  deleteReason: string | null
}

export interface CommentModerationQuery {
  status: CommentModerationStatus
  /** 按评论文字模糊匹配 */
  keyword?: string
  /** 只看某部作品下的评论 */
  articleId?: string
  /** 只看某位用户写的评论 */
  userId?: string
  /** 1-indexed */
  page: number
  size: number
}

export interface CommentDeletion {
  articleId: string
  /** 一共删了几条（含随根评论一起删的回复） */
  deletedCount: number
}

export interface CommentApproval {
  articleId: string
  commentId: string
}

/** 删一条根评论会连带删掉几条回复；回复本身不连带 */
export function repliesRemovedWith(comment: ModerationComment): number {
  return comment.parentId === null ? comment.replyCount : 0
}
