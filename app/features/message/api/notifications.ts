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
 * FORUM_REPLY_HIGHLIGHTED（targetType=TOPIC），作品评论的 ARTICLE_COMMENT_MENTION
 * （targetType=ARTICLE，payload.articleType 决定跳哪个详情路由），以及作品审核结论 CONTENT_*
 * （targetType=ARTICLE，系统发出、没有 actor；payload 为 title、articleType，驳回、下架、删除时带 reason）。
 *
 * 订单与售后（targetType=ORDER，targetId 为订单 id，系统发出、没有 actor；payload 总有 orderNo）：
 *   给店主（以 MERCHANT_ 开头，点开进商户后台）——
 *     MERCHANT_ORDER_PAID 买家付了款该发货、MERCHANT_ORDER_COMPLETED 订单完成，
 *     MERCHANT_AFTER_SALE_REQUESTED 买家申请售后该答复、MERCHANT_AFTER_SALE_RETURN_SHIPPED 买家寄回了退货（carrier、trackingNo）；
 *   给买家——
 *     ORDER_SHIPPED 发货了（carrier、trackingNo）、ORDER_TIMEOUT_CANCELLED 超时未付款取消、ORDER_AUTO_CONFIRMED 系统代为确认收货、
 *     ORDER_PAYMENT_UNAPPLIED 收到一笔付款但订单已不能再付、钱没入账会原路退回（amount、tradeNo）、
 *     ORDER_PAYMENT_RETURNED 那笔没入账的钱已退回（amount），
 *     AFTER_SALE_APPROVED 退货退款获同意请寄回、AFTER_SALE_REJECTED 店主拒绝（note，可申请平台介入）、
 *     AFTER_SALE_CLOSED 售后关闭（可能带 note）、ORDER_REFUNDED 售后退款已原路退回（amount 或 points）。
 *   售后类事件另带 afterSaleId（十进制字符串）。点开去哪见 notification-destination。
 *
 * 提现办结（targetType=WITHDRAWAL，targetId 为提现 id，只发给店主，系统发出；payload 有 withdrawalNo、amount）：
 *   MERCHANT_WITHDRAWAL_PAID 平台已打款（paymentReference）、MERCHANT_WITHDRAWAL_REJECTED 被驳回、钱回到可提现（reason）。
 * payload 是产生方写入的展示快照。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'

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

export interface NotificationPage {
  list: NotificationItem[]
  nextCursor: string | null
  hasMore: boolean
  unreadCount: number
}

export interface NotificationServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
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
    () => fetcher<ApiNotificationPage>('/api/messages/notifications', buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: { cursor: request.cursor, size: request.size }
    })),
    'api.message.fetchNotifications'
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
    () => fetcher<{ total: number }>('/api/messages/notifications/unread-count',
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.message.fetchNotificationUnreadCount'
  )
  return result.total
}

export async function markNotificationRead(
  id: ApiId,
  options: NotificationServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<{ updated: number }>(
      `/api/messages/notifications/${encodeURIComponent(normalizeId(id, 'notification id'))}/read`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })
    ),
    'api.message.markNotificationRead'
  )
}

export async function markAllNotificationsRead(
  options: NotificationServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<{ updated: number }>('/api/messages/notifications/read-all',
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })),
    'api.message.markAllNotificationsRead'
  )
}
