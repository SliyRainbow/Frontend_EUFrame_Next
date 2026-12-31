/**
 * 站内通知的查询和已读操作 API。
 *
 * 通知载荷保存产生时的展示快照，目标导航由通知目标映射负责；此模块统一处理传输与数据映射。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'

export type NotificationType
  = | 'FORUM_REPLY'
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
    | 'FORUM_MODERATOR_APPROVED'
    | 'FORUM_MODERATOR_REJECTED'
    | 'ARTICLE_COMMENT'
    | 'ARTICLE_COMMENT_REPLY'
    | 'ARTICLE_COMMENT_MENTION'
    | 'ARTICLE_LIKE'
    | 'ARTICLE_COMMENT_LIKE'
    | 'CONTENT_APPROVED'
    | 'CONTENT_REJECTED'
    | 'CONTENT_REVISION_APPROVED'
    | 'CONTENT_REVISION_REJECTED'
    | 'CONTENT_TAKEN_DOWN'
    | 'CONTENT_DELETED'
    | 'COMMENT_DELETED'
    | 'MERCHANT_ORDER_PAID'
    | 'MERCHANT_ORDER_COMPLETED'
    | 'MERCHANT_AFTER_SALE_REQUESTED'
    | 'MERCHANT_AFTER_SALE_RETURN_SHIPPED'
    | 'ORDER_SHIPPED'
    | 'ORDER_TIMEOUT_CANCELLED'
    | 'ORDER_AUTO_CONFIRMED'
    | 'ORDER_PAYMENT_UNAPPLIED'
    | 'ORDER_PAYMENT_RETURNED'
    | 'AFTER_SALE_APPROVED'
    | 'AFTER_SALE_REJECTED'
    | 'AFTER_SALE_CLOSED'
    | 'ORDER_REFUNDED'
    | 'MERCHANT_WITHDRAWAL_PAID'
    | 'MERCHANT_WITHDRAWAL_REJECTED'
    | 'MODERATION_REPORT_RESOLVED'
    | 'MODERATION_REPORT_DISMISSED'
    | 'MODERATION_SANCTION_MUTED'
    | 'MODERATION_SANCTION_UNMUTED'
    | 'MODERATION_APPEAL_APPROVED'
    | 'MODERATION_APPEAL_REJECTED'
    | string

export interface NotificationItem {
  id: string
  type: NotificationType
  actorId: string | null
  actorName: string | null
  actorAvatar: string | null
  /** TOPIC（帖子 id）、ARTICLE（作品 id）、ORDER（订单 id）或 WITHDRAWAL（提现 id），targetId 随之而定 */
  targetType: string
  targetId: string
  payload: Record<string, string>
  read: boolean
  createdAt: string
}

export type NotificationCategory = 'all' | 'system' | 'interactions' | 'replies' | 'mentions' | 'likes'
export type NotificationInteractionSubCategory = 'interactions' | 'replies' | 'mentions' | 'likes'
export type NotificationStreamCategory = 'system' | NotificationInteractionSubCategory

export interface NotificationUnreadCount {
  total: number
  systemUnreadCount: number
  interactionsUnreadCount: number
  repliesUnreadCount: number
  mentionsUnreadCount: number
  likesUnreadCount: number
}

export interface NotificationPage {
  list: NotificationItem[]
  nextCursor: string | null
  hasMore: boolean
  unreadCount: number
  systemUnreadCount?: number
  interactionsUnreadCount?: number
  repliesUnreadCount?: number
  mentionsUnreadCount?: number
  likesUnreadCount?: number
}

export interface NotificationPreferences {
  muteReplies: boolean
  muteMentions: boolean
  muteLikes: boolean
  muteSystem: boolean
}

export type UpdateNotificationPreferencesRequest = Partial<NotificationPreferences>

export interface NotificationServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

export interface MarkAllNotificationsReadOptions extends NotificationServiceOptions {
  category?: NotificationCategory
}

type ApiNotificationItem = Omit<NotificationItem, 'id' | 'actorId'> & { id: ApiId, actorId: ApiId | null }
type ApiNotificationPage = Omit<NotificationPage, 'list' | 'nextCursor'> & {
  list: ApiNotificationItem[]
  nextCursor: ApiId | null
}
type ApiNotificationUnreadCount = Partial<NotificationUnreadCount>
type ApiNotificationPreferences = Partial<NotificationPreferences>

function toNonNegativeCount(value: unknown): number {
  const numeric = Number(value ?? 0)
  return Number.isFinite(numeric) ? Math.max(0, numeric) : 0
}

function toOptionalCount(value: unknown): number | undefined {
  if (value == null) return undefined
  const numeric = Number(value)
  return Number.isFinite(numeric) ? Math.max(0, numeric) : undefined
}

function normalizeNotificationPreferences(value?: ApiNotificationPreferences | null): NotificationPreferences {
  return {
    muteReplies: Boolean(value?.muteReplies),
    muteMentions: Boolean(value?.muteMentions),
    muteLikes: Boolean(value?.muteLikes),
    muteSystem: Boolean(value?.muteSystem)
  }
}

export function mapNotificationItem(value: ApiNotificationItem): NotificationItem {
  return {
    ...value,
    id: normalizeId(value.id, 'notification id'),
    actorId: value.actorId == null ? null : normalizeId(value.actorId, 'actor id'),
    payload: value.payload ?? {}
  }
}

export async function fetchNotificationUnreadCount(
  options: NotificationServiceOptions = {}
): Promise<NotificationUnreadCount> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<ApiNotificationUnreadCount>('/api/v1/messages/notifications/unread', buildOptions({
      apiBase: options.apiBase,
      signal: options.signal
    })),
    'api.message.fetchNotificationUnread'
  )
  return {
    total: toNonNegativeCount(result?.total),
    systemUnreadCount: toNonNegativeCount(result?.systemUnreadCount),
    interactionsUnreadCount: toNonNegativeCount(result?.interactionsUnreadCount),
    repliesUnreadCount: toNonNegativeCount(result?.repliesUnreadCount),
    mentionsUnreadCount: toNonNegativeCount(result?.mentionsUnreadCount),
    likesUnreadCount: toNonNegativeCount(result?.likesUnreadCount)
  }
}

export async function fetchNotificationUnreadTotal(
  options: NotificationServiceOptions = {}
): Promise<number> {
  const counts = await fetchNotificationUnreadCount(options)
  return counts.total
}

export async function fetchNotifications(
  request: { cursor?: string, size?: number, category?: NotificationCategory } = {},
  options: NotificationServiceOptions = {}
): Promise<NotificationPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<ApiNotificationPage>('/api/v1/messages/notifications', buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: { cursor: request.cursor, size: request.size, category: request.category }
    })),
    'api.message.fetchNotifications'
  )
  const list = page.list.map(mapNotificationItem)
  const unreadCount = toNonNegativeCount(page.unreadCount)
  const decodedSystem = toOptionalCount(page.systemUnreadCount)
  const decodedInteractions = toOptionalCount(page.interactionsUnreadCount)
  const decodedReplies = toOptionalCount(page.repliesUnreadCount)
  const decodedMentions = toOptionalCount(page.mentionsUnreadCount)
  const decodedLikes = toOptionalCount(page.likesUnreadCount)
  const systemUnreadCount = decodedSystem
    ?? (decodedInteractions !== undefined
      ? Math.max(0, unreadCount - decodedInteractions)
      : list.filter(item => item.actorId == null && !item.read).length)
  const interactionsUnreadCount = decodedInteractions
    ?? (decodedSystem !== undefined
      ? Math.max(0, unreadCount - decodedSystem)
      : Math.max(0, unreadCount - systemUnreadCount))
  return {
    list,
    nextCursor: page.nextCursor == null ? null : normalizeId(page.nextCursor, 'cursor'),
    hasMore: page.hasMore,
    unreadCount,
    systemUnreadCount,
    interactionsUnreadCount,
    ...(decodedReplies !== undefined ? { repliesUnreadCount: decodedReplies } : {}),
    ...(decodedMentions !== undefined ? { mentionsUnreadCount: decodedMentions } : {}),
    ...(decodedLikes !== undefined ? { likesUnreadCount: decodedLikes } : {})
  }
}

export async function fetchNotificationPreferences(
  options: NotificationServiceOptions = {}
): Promise<NotificationPreferences> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<ApiNotificationPreferences>('/api/v1/messages/notifications/preferences', buildOptions({
      apiBase: options.apiBase,
      signal: options.signal
    })),
    'api.message.fetchNotificationPreferences'
  )
  return normalizeNotificationPreferences(result)
}

export async function updateNotificationPreferences(
  patch: UpdateNotificationPreferencesRequest,
  options: NotificationServiceOptions = {}
): Promise<NotificationPreferences> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<ApiNotificationPreferences>('/api/v1/messages/notifications/preferences', buildOptions({
      apiBase: options.apiBase,
      method: 'PUT',
      body: patch,
      signal: options.signal
    })),
    'api.message.updateNotificationPreferences'
  )
  return normalizeNotificationPreferences(result)
}

export async function markNotificationRead(
  id: ApiId,
  options: NotificationServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<{ updated: number }>(
      `/api/v1/messages/notifications/${encodeURIComponent(normalizeId(id, 'notification id'))}/read`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })
    ),
    'api.message.markNotificationRead'
  )
}

export async function markAllNotificationsRead(
  options: MarkAllNotificationsReadOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<{ updated: number }>('/api/v1/messages/notifications/read',
      buildOptions({
        apiBase: options.apiBase,
        method: 'POST',
        signal: options.signal,
        query: options.category ? { category: options.category } : undefined
      })),
    'api.message.markAllNotificationsRead'
  )
}
