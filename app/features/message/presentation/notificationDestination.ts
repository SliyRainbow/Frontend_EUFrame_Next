import { resolveArticleDetailRoute, resolveCreatorEditRoute } from '../../../utils/articleRoutes'
import { safeInternalRoute } from '../../../utils/safeUrl'
import type { NotificationItem } from '../api/notifications'

/** 需要作者修改作品的审核结果，跳转至创作中心的对应编辑页。 */
const CONTENT_OUTCOMES_FOR_EDITOR = new Set(['CONTENT_REJECTED', 'CONTENT_REVISION_REJECTED', 'CONTENT_TAKEN_DOWN'])

/** 给店主的售后通知（买家申请了、买家寄回了）：点开落到商户后台的那张售后单。 */
const MERCHANT_AFTER_SALE_EVENTS = new Set(['MERCHANT_AFTER_SALE_REQUESTED', 'MERCHANT_AFTER_SALE_RETURN_SHIPPED'])
/** 给买家的售后通知（同意退货、被拒、关闭、退款到账）：点开落到买家的那张售后单。 */
const BUYER_AFTER_SALE_EVENTS = new Set(['AFTER_SALE_APPROVED', 'AFTER_SALE_REJECTED', 'AFTER_SALE_CLOSED', 'ORDER_REFUNDED'])
/** 治理域通知（举报处置、禁言/解除禁言、处罚申诉结果）：统一直达用户治理中心。 */
const MODERATION_TARGETS = new Set(['REPORT', 'SANCTION', 'SANCTION_APPEAL'])
const ACCOUNT_MODERATION_ROUTE = '/account/moderation'

/**
 * 点开一条通知去哪；null 表示哪也不去（删掉的作品已经不在了）。
 * 作品详情页按类型分路由，路由表属于前端，后端只回 payload.articleType。
 */
export function notificationDestination(item: NotificationItem): string | null {
  const explicitLink = safeInternalRoute(item.payload?.link)
  if (explicitLink) return explicitLink
  if (item.type.startsWith('MODERATION_') || MODERATION_TARGETS.has(item.targetType)) {
    return ACCOUNT_MODERATION_ROUTE
  }
  if (!item.targetId) return null
  if (item.targetType === 'TOPIC') return `/community/topic/${item.targetId}`
  if (item.targetType === 'BOARD') return `/community?board=${encodeURIComponent(item.targetId)}`
  if (item.targetType === 'ORDER') return orderNotificationDestination(item)
  // 提现办结（已打款、被驳回）只发给店主：点开进商户后台的资金页
  if (item.targetType === 'WITHDRAWAL') return '/merchant/finance'
  if (item.targetType !== 'ARTICLE' || item.type === 'CONTENT_DELETED') return null
  if (CONTENT_OUTCOMES_FOR_EDITOR.has(item.type)) return resolveCreatorEditRoute({ id: item.targetId })
  const detail = resolveArticleDetailRoute(item.payload?.articleType, item.targetId)
  if (!detail) return null
  // 带上评论锚点，落地后 CommentPanel 会自动翻页定位到那条评论；被删掉的评论已经找不到了，只回到作品
  const commentId = item.type === 'COMMENT_DELETED' ? undefined : item.payload?.commentId
  return commentId ? `${detail}?comment=${commentId}` : detail
}

/**
 * 订单与售后的通知（targetType ORDER，targetId 是订单 id）。
 *
 * <p>后端约定给店主的类型以 MERCHANT_ 开头、点开进商户后台，其余是买家的、点开进账户中心。
 * 售后类的落到那张售后单（payload.afterSaleId）；万一没带 afterSaleId，退回到订单页——
 * 从订单页也找得到它的售后。将来新加的 MERCHANT_ 类型照前缀进商户后台的订单页，不至于把店主送去买家的页面。</p>
 */
function orderNotificationDestination(item: NotificationItem): string {
  const orderId = encodeURIComponent(item.targetId)
  const afterSaleId = item.payload?.afterSaleId ? encodeURIComponent(item.payload.afterSaleId) : null
  if (item.type.startsWith('MERCHANT_')) {
    return MERCHANT_AFTER_SALE_EVENTS.has(item.type) && afterSaleId
      ? `/merchant/after-sales/${afterSaleId}`
      : `/merchant/orders?orderId=${orderId}`
  }
  return BUYER_AFTER_SALE_EVENTS.has(item.type) && afterSaleId
    ? `/account/after-sales/${afterSaleId}`
    : `/account/orders/${orderId}`
}
