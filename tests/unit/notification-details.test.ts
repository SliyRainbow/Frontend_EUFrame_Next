/**
 * 商城通知下面的那几行事实：订单号或提现单号、物流、金额或积分、支付流水号或打款流水号、说明。
 *
 * 钉住：只摆 payload 里真有的、金额补足分位、店主的拒绝原因用「拒绝原因」并醒目显示、
 * 作品与帖子类通知一律不摆（它们的原因由页面原有逻辑展示，不重复）；以及每种订单事件都有文案。
 */
import { useI18n } from '#imports'
import { commerceNotificationDetails } from '../../app/features/message/presentation/notification-details'
import type { NotificationItem } from '../../app/features/message/api/notifications'
import enUS from '../../app/i18n/locales/en-US'
import zhCN from '../../app/i18n/locales/zh-CN'

const { t } = useI18n()

function notice(type: string, payload: Record<string, string>, targetType = 'ORDER'): NotificationItem {
  return {
    id: '1', type, actorId: null, actorName: null, actorAvatar: null, targetType, targetId: '9',
    payload, read: false, createdAt: '2026-10-03T08:00:00Z'
  }
}

describe('commerceNotificationDetails', () => {
  it('lists the order number and the parcel for a shipped order', () => {
    const details = commerceNotificationDetails(notice('ORDER_SHIPPED', { orderNo: '202610010001', carrier: '顺丰速运', trackingNo: 'SF123' }), t)

    expect(details.map(detail => detail.text)).toEqual(['订单号 202610010001', '物流：顺丰速运 SF123'])
    expect(details.every(detail => !detail.emphasis)).toBe(true)
  })

  it('shows the money that did not go through, with its payment reference', () => {
    const details = commerceNotificationDetails(notice('ORDER_PAYMENT_UNAPPLIED', { orderNo: 'EU1', amount: '79.8', tradeNo: 'T2026' }), t)

    expect(details.map(detail => detail.key)).toEqual(['orderNo', 'amount', 'tradeNo'])
    expect(details[1]!.text).toBe('金额：¥79.80')
    expect(details[2]!.text).toBe('支付流水号：T2026')
  })

  it('shows refunded points and the reason a shop declined, the reason stands out', () => {
    expect(commerceNotificationDetails(notice('ORDER_REFUNDED', { orderNo: 'EU1', points: '600', afterSaleId: '5' }), t)
      .map(detail => detail.text)).toEqual(['订单号 EU1', '积分：600'])

    const rejected = commerceNotificationDetails(notice('AFTER_SALE_REJECTED', { orderNo: 'EU1', note: '商品已拆封', afterSaleId: '5' }), t)
    expect(rejected.at(-1)).toEqual({ key: 'note', text: '拒绝原因：商品已拆封', emphasis: true })

    const closed = commerceNotificationDetails(notice('AFTER_SALE_CLOSED', { orderNo: 'EU1', note: '平台核实后不支持' }), t)
    expect(closed.at(-1)?.text).toBe('说明：平台核实后不支持')
  })

  it('leaves content and forum notifications to the existing reason line', () => {
    expect(commerceNotificationDetails(notice('CONTENT_REJECTED', { title: '小马', reason: '侵权', note: 'x' }, 'ARTICLE'), t)).toEqual([])
  })

  it('shows a paid withdrawal with its payout reference, and why one was rejected', () => {
    const paid = commerceNotificationDetails(notice('MERCHANT_WITHDRAWAL_PAID',
      { withdrawalNo: 'WD1', amount: '200', paymentReference: '2026102022001' }, 'WITHDRAWAL'), t)
    expect(paid.map(detail => detail.key)).toEqual(['withdrawalNo', 'amount', 'paymentReference'])
    expect(paid[1]!.text).toContain('200.00')

    const rejected = commerceNotificationDetails(notice('MERCHANT_WITHDRAWAL_REJECTED',
      { withdrawalNo: 'WD2', amount: '475', reason: '开户行与卡号不符' }, 'WITHDRAWAL'), t)
    expect(rejected.at(-1)).toMatchObject({ key: 'note', emphasis: true })
    expect(rejected.at(-1)!.text).toContain('开户行与卡号不符')
  })

  it('has a sentence for every commerce event in both languages', () => {
    const events = [
      'MERCHANT_ORDER_PAID', 'MERCHANT_ORDER_COMPLETED', 'MERCHANT_AFTER_SALE_REQUESTED', 'MERCHANT_AFTER_SALE_RETURN_SHIPPED',
      'ORDER_SHIPPED', 'ORDER_TIMEOUT_CANCELLED', 'ORDER_AUTO_CONFIRMED', 'ORDER_PAYMENT_UNAPPLIED', 'ORDER_PAYMENT_RETURNED',
      'AFTER_SALE_APPROVED', 'AFTER_SALE_REJECTED', 'AFTER_SALE_CLOSED', 'ORDER_REFUNDED',
      'MERCHANT_WITHDRAWAL_PAID', 'MERCHANT_WITHDRAWAL_REJECTED'
    ]
    for (const locale of [zhCN, enUS]) {
      const types = (locale as unknown as { messages: { notifications: { types: Record<string, unknown> } } }).messages.notifications.types
      for (const event of events) expect(typeof types[event], event).toBe('string')
    }
  })
})
