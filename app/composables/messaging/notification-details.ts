import { formatMoneyAmount } from '../../utils/amount'
import type { NotificationItem } from '../../services/message/notification-service'

type Translate = (key: string, values?: Record<string, unknown>) => string

/** 通知下面的一行事实。 */
export interface NotificationDetail {
  /** 渲染用的键，也用在 data-testid 上。 */
  key: 'orderNo' | 'withdrawalNo' | 'tracking' | 'amount' | 'points' | 'tradeNo' | 'paymentReference' | 'note'
  text: string
  /** 要引起注意的（店主的拒绝原因、关闭说明）用醒目的颜色，与作品驳回原因同一种。 */
  emphasis: boolean
}

/** 商城类通知：订单与售后（ORDER）、提现办结（WITHDRAWAL）。 */
const COMMERCE_TARGETS = new Set(['ORDER', 'WITHDRAWAL'])

/**
 * 商城通知附带的事实，一条一行：订单号或提现单号、承运商与运单号、金额或积分、支付流水号或打款流水号、说明。
 *
 * <p>只摆 payload 里真有的（每种事件带的字段不同，见 notification-service 的说明）；
 * 不是商城类的通知一律返回空表——作品、帖子类通知的原因等字段由页面原有的逻辑展示，不在这里重复。</p>
 */
export function commerceNotificationDetails(item: NotificationItem, t: Translate): NotificationDetail[] {
  if (!COMMERCE_TARGETS.has(item.targetType)) return []
  const payload = item.payload
  const details: NotificationDetail[] = []
  if (payload.orderNo) {
    details.push({ key: 'orderNo', text: t('messages.notifications.orderNo', { no: payload.orderNo }), emphasis: false })
  }
  if (payload.withdrawalNo) {
    details.push({
      key: 'withdrawalNo',
      text: t('messages.notifications.withdrawalNo', { no: payload.withdrawalNo }),
      emphasis: false
    })
  }
  if (payload.carrier && payload.trackingNo) {
    details.push({
      key: 'tracking',
      text: t('messages.notifications.tracking', { carrier: payload.carrier, trackingNo: payload.trackingNo }),
      emphasis: false
    })
  }
  if (payload.amount) {
    details.push({
      key: 'amount',
      text: t('messages.notifications.amount', { amount: formatMoneyAmount(payload.amount) }),
      emphasis: false
    })
  }
  if (payload.points) {
    details.push({ key: 'points', text: t('messages.notifications.points', { points: payload.points }), emphasis: false })
  }
  if (payload.tradeNo) {
    details.push({ key: 'tradeNo', text: t('messages.notifications.tradeNo', { tradeNo: payload.tradeNo }), emphasis: false })
  }
  if (payload.paymentReference) {
    details.push({
      key: 'paymentReference',
      text: t('messages.notifications.paymentReference', { reference: payload.paymentReference }),
      emphasis: false
    })
  }
  if (payload.reason && item.targetType === 'WITHDRAWAL') {
    // 提现被驳回的原因：店主据此改收款账户或重新申请
    details.push({ key: 'note', text: t('messages.notifications.rejectReason', { reason: payload.reason }), emphasis: true })
  }
  if (payload.note) {
    // 店主拒绝时是拒绝原因（买家据此决定要不要申请平台介入），其余是关闭的说明
    const key = item.type === 'AFTER_SALE_REJECTED' ? 'messages.notifications.refusal' : 'messages.notifications.note'
    details.push({ key: 'note', text: t(key, { note: payload.note }), emphasis: true })
  }
  return details
}
