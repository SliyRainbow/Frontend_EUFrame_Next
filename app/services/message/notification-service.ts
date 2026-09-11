/**
 * 站内通知服务层：对接 euframe-message 的 /api/messages/notifications 端点。
 *
 * 后端契约（NotificationController）：
 *   GET  /api/messages/notifications?cursor&size   -> Result<{ list, nextCursor, hasMore, unreadCount }>
 *   GET  /api/messages/notifications/unread-count  -> Result<{ total }>
 *   POST /api/messages/notifications/{id}/read     -> Result<{ updated }>
 *   POST /api/messages/notifications/read-all      -> Result<{ updated }>
 *
 * 通知 type：论坛系列 FORUM_REPLY / FORUM_REPLY_CHILD / FORUM_ACCEPT /
 * FORUM_TOPIC_APPROVED / FORUM_TOPIC_REJECTED / FORUM_REPLY_LIKE /
 * FORUM_MENTION / FORUM_TOPIC_SCORED / FORUM_TOPIC_FEATURED / FORUM_TOPIC_MOVED /
 * FORUM_REPLY_HIGHLIGHTED（targetType=TOPIC），以及作品评论的 ARTICLE_COMMENT_MENTION
 * （targetType=ARTICLE，payload.articleType 决定跳哪个详情路由）。
 * payload 是产生方写入的展示快照。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../http'
import { normalizeId, type ApiId } from '../../utils/id'

export type NotificationType =
  | 'FORUM_REPLY'
  | 'FORUM_REPLY_CHILD'
  | 'FORUM_ACCEPT'
  | 'FORUM_TOPIC_APPROVED'
  | 'FORUM_TOPIC_REJECTED'
  | 'FORUM_REPLY_LIKE'
  | 'FORUM_MENTION'
  | 'FORUM_TOPIC_SCORED'
  | 'FORUM_TOPIC_FEATURED'
  | 'FORUM_TOPIC_MOVED'
  | 'FORUM_REPLY_HIGHLIGHTED'
  | 'ARTICLE_COMMENT_MENTION'
  | string

export interface NotificationItem {
  id: string
  type: NotificationType
  actorId: string | null
  actorName: string | null
  actorAvatar: string | null
  /** 目前均为 TOPIC，targetId 即帖子 id，点击跳 /community/topic/{targetId} */
  targetType: string
  targetId: string
  payload: Record<string, string>
  read: boolean
  createdAt: string
}

export interface NotificationPage {
  list: NotificationItem[]
  nextCursor: string | null
  hasMore: boolean
  unreadCount: number
}

export interface NotificationServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
}

type ApiNotificationItem = Omit<NotificationItem, 'id' | 'actorId'> & { id: ApiId, actorId: ApiId | null }
type ApiNotificationPage = Omit<NotificationPage, 'list' | 'nextCursor'> & {
  list: ApiNotificationItem[]
  nextCursor: ApiId | null
}

function mapItem(value: ApiNotificationItem): NotificationItem {
  return {
    ...value,
    id: normalizeId(value.id, 'notification id'),
    actorId: value.actorId == null ? null : normalizeId(value.actorId, 'actor id'),
    payload: value.payload ?? {}
  }
}

export async function fetchNotifications(
  request: { cursor?: string, size?: number } = {},
  options: NotificationServiceOptions = {}
): Promise<NotificationPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    fetcher<ApiNotificationPage>('/api/messages/notifications', buildOptions({
      apiBase: options.apiBase,
      query: { cursor: request.cursor, size: request.size }
    })),
    '通知加载失败'
  )
  return {
    list: page.list.map(mapItem),
    nextCursor: page.nextCursor == null ? null : normalizeId(page.nextCursor, 'cursor'),
    hasMore: page.hasMore,
    unreadCount: page.unreadCount
  }
}

export async function fetchNotificationUnreadCount(
  options: NotificationServiceOptions = {}
): Promise<number> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    fetcher<{ total: number }>('/api/messages/notifications/unread-count',
      buildOptions({ apiBase: options.apiBase })),
    '未读数加载失败'
  )
  return result.total
}

export async function markNotificationRead(
  id: ApiId,
  options: NotificationServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    fetcher<{ updated: number }>(
      `/api/messages/notifications/${encodeURIComponent(normalizeId(id, 'notification id'))}/read`,
      buildOptions({ apiBase: options.apiBase, method: 'POST' })
    ),
    '标记已读失败'
  )
}

export async function markAllNotificationsRead(
  options: NotificationServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    fetcher<{ updated: number }>('/api/messages/notifications/read-all',
      buildOptions({ apiBase: options.apiBase, method: 'POST' })),
    '标记已读失败'
  )
}
