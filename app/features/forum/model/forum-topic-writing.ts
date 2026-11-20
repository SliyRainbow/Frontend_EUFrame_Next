import type { ForumBoard, ForumTopicType } from '../api/forum'
import { commentTextToHtml } from '../../../utils/comment-html'

export const FORUM_TITLE_MIN_LENGTH = 2
export const FORUM_TITLE_MAX_LENGTH = 120
export const QUICK_POST_TEXT_LIMIT = 5000
export const QUICK_POST_IMAGE_LIMIT = 6

/** 标题限制与论坛创建接口保持一致。 */
export function forumTitleError(title: string): string | null {
  const length = title.trim().length
  if (length < FORUM_TITLE_MIN_LENGTH) return 'forum.editor.titleTooShort'
  if (length > FORUM_TITLE_MAX_LENGTH) return 'forum.editor.titleTooLong'
  return null
}

/** 前端仅提供权限提示，最终发帖权限由后端按当前会话核验。 */
export function canPostToForumBoard(board: ForumBoard, role: string, canModerate: boolean): boolean {
  const siteWide = role === 'ADMIN' || role === 'EDITOR'
  if (board.postAccess === 'VIP') return role === 'VIP' || siteWide
  if (board.postAccess === 'MODERATOR') return canModerate || siteWide
  return true
}

/** 快速输入转换为现有编辑器使用的 HTML，用户输入始终作为文本转义。 */
export function quickPostPayload(input: {
  board: string
  title: string
  topicName?: string
  text: string
  type: ForumTopicType
  images: readonly string[]
  cover: string
}) {
  return {
    board: input.board,
    title: input.title.trim(),
    topic: input.topicName?.trim() || undefined,
    content: commentTextToHtml(input.text, [], input.images),
    type: input.type,
    coverImage: input.images.includes(input.cover) ? input.cover : undefined,
    viewAccess: 'PUBLIC' as const,
    tags: [],
    draft: false
  }
}
