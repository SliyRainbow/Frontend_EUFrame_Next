import { notificationDestination } from '../../app/features/message/presentation/notification-destination'
import type { NotificationItem } from '../../app/features/message/api/notifications'

function notification(overrides: Partial<NotificationItem>): NotificationItem {
  return {
    id: '1', type: 'ARTICLE_COMMENT_MENTION', actorId: '5', actorName: '夜流', actorAvatar: null,
    targetType: 'ARTICLE', targetId: '77', payload: { articleType: 'LITERATURE' }, read: false,
    createdAt: '2026-09-27T00:00:00Z', ...overrides
  }
}

describe('notificationDestination', () => {
  it('opens a comment mention at the comment itself', () => {
    expect(notificationDestination(notification({ payload: { articleType: 'VIDEO', commentId: '501' } })))
      .toBe('/video/77?comment=501')
  })

  it('takes a deleted comment back to its work only, since the comment can no longer be found', () => {
    expect(notificationDestination(notification({
      type: 'COMMENT_DELETED', actorId: null,
      payload: { articleType: 'LITERATURE', commentId: '501', title: '小马的故事', reason: '广告引流' }
    }))).toBe('/literature/77')
  })

  it('sends outcomes the author has to act on to the editor, and a deleted work nowhere', () => {
    expect(notificationDestination(notification({ type: 'CONTENT_TAKEN_DOWN', actorId: null }))).toBe('/creator/77')
    expect(notificationDestination(notification({ type: 'CONTENT_DELETED', actorId: null }))).toBeNull()
  })

  it('opens forum notifications at the topic', () => {
    expect(notificationDestination(notification({ type: 'FORUM_REPLY', targetType: 'TOPIC', targetId: '42' })))
      .toBe('/community/topic/42')
  })
})

describe('notificationDestination · orders and after-sales', () => {
  /** 订单类通知：系统发出、没有 actor；targetId 是订单 id，payload 总有 orderNo。 */
  function orderNotice(type: string, payload: Record<string, string> = {}): NotificationItem {
    return notification({ type, actorId: null, actorName: null, targetType: 'ORDER', targetId: '9', payload: { orderNo: '202610010001', ...payload } })
  }

  it('sends shop owners to the merchant order page for paid and completed orders', () => {
    expect(notificationDestination(orderNotice('MERCHANT_ORDER_PAID'))).toBe('/merchant/orders?orderId=9')
    expect(notificationDestination(orderNotice('MERCHANT_ORDER_COMPLETED'))).toBe('/merchant/orders?orderId=9')
  })

  it('sends shop owners to the after-sale itself when a buyer asks or ships a return', () => {
    expect(notificationDestination(orderNotice('MERCHANT_AFTER_SALE_REQUESTED', { afterSaleId: '5' })))
      .toBe('/merchant/after-sales/5')
    expect(notificationDestination(orderNotice('MERCHANT_AFTER_SALE_RETURN_SHIPPED',
      { afterSaleId: '5', carrier: '顺丰', trackingNo: 'SF1' }))).toBe('/merchant/after-sales/5')
  })

  it('sends buyers to their order for shipping, cancellation, auto-confirmation and unapplied payments', () => {
    for (const type of ['ORDER_SHIPPED', 'ORDER_TIMEOUT_CANCELLED', 'ORDER_AUTO_CONFIRMED', 'ORDER_PAYMENT_UNAPPLIED', 'ORDER_PAYMENT_RETURNED']) {
      expect(notificationDestination(orderNotice(type, { amount: '79.80' })), type).toBe('/account/orders/9')
    }
  })

  it('sends buyers to their after-sale for answers, closures and refunds', () => {
    for (const type of ['AFTER_SALE_APPROVED', 'AFTER_SALE_REJECTED', 'AFTER_SALE_CLOSED', 'ORDER_REFUNDED']) {
      expect(notificationDestination(orderNotice(type, { afterSaleId: '5', note: '已打包' })), type).toBe('/account/after-sales/5')
    }
  })

  it('falls back to the order when an after-sale notice lacks its id', () => {
    expect(notificationDestination(orderNotice('AFTER_SALE_REJECTED'))).toBe('/account/orders/9')
    expect(notificationDestination(orderNotice('MERCHANT_AFTER_SALE_REQUESTED'))).toBe('/merchant/orders?orderId=9')
  })

  it('sends shop owners to their finance page when a withdrawal is paid or rejected', () => {
    for (const type of ['MERCHANT_WITHDRAWAL_PAID', 'MERCHANT_WITHDRAWAL_REJECTED']) {
      expect(notificationDestination(notification({ type, actorId: null, actorName: null, targetType: 'WITHDRAWAL',
        targetId: '7', payload: { withdrawalNo: 'WD1', amount: '200' } }))).toBe('/merchant/finance')
    }
  })

  it('keeps unknown shop-owner events in the merchant center', () => {
    // 后端约定给店主的都以 MERCHANT_ 开头：将来新加的类型也不该把店主送去买家的页面
    expect(notificationDestination(orderNotice('MERCHANT_SOMETHING_NEW'))).toBe('/merchant/orders?orderId=9')
    expect(notificationDestination(orderNotice('ORDER_SOMETHING_NEW'))).toBe('/account/orders/9')
  })
})
