/**
 * 售后模型里的判定函数与报文映射。
 *
 * 判定函数是「按钮该不该亮」的唯一来源，钉的是与后端 `AfterSale` 状态机同口径的规则；
 * 映射钉的是 id 与金额的字符串化（Long 超过 2^53 丢精度、BigDecimal 线上是 number）。
 */
import { describe, expect, it } from 'vitest'
import {
  afterSaleTypesFor,
  buyerCanEscalate,
  buyerCanShipReturn,
  buyerCanWithdraw,
  holdsShipment,
  isAfterSaleOpen,
  merchantCanAnswer,
  merchantCanReceiveReturn,
  platformCanDecide,
  type AfterSale,
  type AfterSaleStatus
} from '../../app/features/commerce/model/afterSale'
import { buildAfterSalePath, mapAfterSaleDetail } from '../../app/features/commerce/api/afterSaleMapping'
import type { Order, OrderStatus } from '../../app/features/commerce/model/order'

const NOW = new Date('2026-10-03T08:00:00Z')

function afterSale(status: AfterSaleStatus, overrides: Partial<AfterSale> = {}): AfterSale {
  return {
    id: '5',
    orderId: '9',
    orderNo: '202610010001',
    buyerUserId: '21',
    merchantId: '11',
    merchantName: '周边小铺',
    type: 'REFUND_ONLY',
    status,
    reason: '拍错了',
    resolutionNote: null,
    dueAt: null,
    returnReceiverName: null,
    returnReceiverPhone: null,
    returnReceiverAddress: null,
    returnCarrier: null,
    returnTrackingNo: null,
    returnShippedAt: null,
    paymentMethod: 'BALANCE',
    refundAmount: '79.8',
    refundPoints: 0,
    createdAt: '2026-10-01T08:00:00Z',
    closedAt: null,
    ...overrides
  }
}

function order(status: OrderStatus, confirmedAt: string | null = null): Order {
  return {
    id: '9',
    orderNo: '202610010001',
    buyerUserId: '21',
    merchantId: '11',
    merchantName: '周边小铺',
    merchantAvatarUrl: null,
    status,
    paymentMethod: status === 'PENDING_PAYMENT' ? null : 'BALANCE',
    totalAmount: '79.8',
    totalPoints: 0,
    shippingAmount: '0',
    shippingPoints: 0,
    discountAmount: '0',
    paidAt: status === 'PENDING_PAYMENT' ? null : '2026-10-01T08:00:00Z',
    cancelledAt: null,
    cancelReason: null,
    createdAt: '2026-10-01T08:00:00Z',
    lines: [],
    shipment: {
      receiverName: '阿绫',
      receiverPhone: '13800000000',
      province: '浙江省',
      city: '杭州市',
      district: '西湖区',
      detail: '文三路 100 号',
      postalCode: null,
      carrier: null,
      trackingNo: null,
      shippedAt: null,
      merchantNote: null,
      confirmedAt
    }
  }
}

describe('which after-sale an order can ask for', () => {
  it('lets an unshipped order only ask for its money back', () => {
    expect(afterSaleTypesFor(order('PAID'), NOW)).toEqual(['REFUND_ONLY'])
  })

  it('lets a shipped order ask either way', () => {
    expect(afterSaleTypesFor(order('SHIPPED'), NOW)).toEqual(['REFUND_ONLY', 'RETURN_AND_REFUND'])
  })

  it('lets a received order ask only within seven days of receipt', () => {
    expect(afterSaleTypesFor(order('FULFILLED', '2026-09-27T08:00:00Z'), NOW)).toHaveLength(2)
    expect(afterSaleTypesFor(order('FULFILLED', '2026-09-25T08:00:00Z'), NOW)).toEqual([])
    // 没有收货时间（早年的旧单）就算不出期限
    expect(afterSaleTypesFor(order('FULFILLED', null), NOW)).toEqual([])
  })

  it('gives nothing to unpaid, cancelled or refunded orders', () => {
    for (const status of ['PENDING_PAYMENT', 'CANCELLED', 'REFUNDED'] as const) {
      expect(afterSaleTypesFor(order(status), NOW)).toEqual([])
    }
  })
})

describe('who can do what with an after-sale', () => {
  it('knows which requests are still open', () => {
    expect(isAfterSaleOpen('REFUNDING')).toBe(true)
    expect(['REFUNDED', 'WITHDRAWN', 'CLOSED'].map(s => isAfterSaleOpen(s as AfterSaleStatus)))
      .toEqual([false, false, false])
  })

  it('lets the buyer withdraw until the goods or the money are on their way', () => {
    expect(buyerCanWithdraw(afterSale('AWAITING_RETURN'))).toBe(true)
    expect(buyerCanWithdraw(afterSale('RETURN_SHIPPED'))).toBe(false)
    expect(buyerCanWithdraw(afterSale('REFUNDING'))).toBe(false)
  })

  it('lets the buyer escalate a rejection only before its deadline', () => {
    expect(buyerCanEscalate(afterSale('REJECTED', { dueAt: '2026-10-05T08:00:00Z' }), NOW)).toBe(true)
    expect(buyerCanEscalate(afterSale('REJECTED', { dueAt: '2026-10-02T08:00:00Z' }), NOW)).toBe(false)
    expect(buyerCanEscalate(afterSale('REQUESTED', { dueAt: '2026-10-05T08:00:00Z' }), NOW)).toBe(false)
  })

  it('splits the steps between buyer, shop and platform', () => {
    expect(buyerCanShipReturn(afterSale('AWAITING_RETURN'))).toBe(true)
    expect(merchantCanAnswer(afterSale('REQUESTED'))).toBe(true)
    // 交给平台之后店主不能再改口
    expect(merchantCanAnswer(afterSale('ESCALATED'))).toBe(false)
    expect(merchantCanReceiveReturn(afterSale('RETURN_SHIPPED'))).toBe(true)
    expect(platformCanDecide(afterSale('ESCALATED'))).toBe(true)
    expect(platformCanDecide(afterSale('REQUESTED'))).toBe(false)
  })

  it('holds shipping until the shop has answered, but not after a rejection', () => {
    expect(holdsShipment(afterSale('REQUESTED'))).toBe(true)
    expect(holdsShipment(afterSale('REJECTED'))).toBe(false)
    expect(holdsShipment(afterSale('ESCALATED'))).toBe(true)
    expect(holdsShipment(afterSale('CLOSED'))).toBe(false)
  })
})

describe('after-sale wire mapping', () => {
  it('turns ids and amounts into strings', () => {
    const detail = mapAfterSaleDetail({
      afterSale: { ...afterSale('REFUNDED'), id: '9007199254740993', orderId: 9, buyerUserId: 21, merchantId: 11,
        refundAmount: 79.8 },
      timeline: [{ from: null, to: 'REQUESTED', actor: 'BUYER', actorId: 21, note: null,
        createdAt: '2026-10-01T08:00:00Z' },
      { from: 'REFUNDING', to: 'REFUNDING', actor: 'SYSTEM', actorId: null, note: '通道拒绝', refundProgress: 'FAILED',
        createdAt: '2026-10-01T08:00:01Z' }],
      refunds: [{ id: 3, refundNo: 'RF20261001080000a1b2c3d4', orderId: 9, orderNo: '202610010001', afterSaleId: 5,
        payNo: null, channelTradeNo: null, method: 'BALANCE', amount: 79.8, points: null, status: 'SUCCEEDED',
        failureReason: null, createdAt: '2026-10-01T08:00:00Z', finishedAt: '2026-10-01T08:00:01Z' }]
    })

    expect(detail.afterSale.id).toBe('9007199254740993')
    expect(detail.afterSale.orderId).toBe('9')
    expect(detail.afterSale.buyerUserId).toBe('21')
    expect(detail.afterSale.refundAmount).toBe('79.8')
    expect(detail.timeline[0]!.actorId).toBe('21')
    // 换了状态的记录没有退款进展（后端省略这个键时也一样）；退款中途的进展原样带上
    expect(detail.timeline[0]!.refundProgress).toBeNull()
    expect(detail.timeline[1]!.refundProgress).toBe('FAILED')
    expect(detail.refunds[0]!.afterSaleId).toBe('5')
    expect(detail.refunds[0]!.amount).toBe('79.8')
  })

  it('builds after-sale resource paths with URI-encoded ids and optional actions', () => {
    expect(buildAfterSalePath('/api/v1/commerce/claims', '5')).toBe('/api/v1/commerce/claims/5')
    expect(buildAfterSalePath('/api/v1/commerce/claims', '5', 'withdraw')).toBe('/api/v1/commerce/claims/5/withdraw')
    expect(buildAfterSalePath('/api/v1/commerce/merchant/claims', 'id/with space', 'approve'))
      .toBe('/api/v1/commerce/merchant/claims/id%2Fwith%20space/approve')
  })
})
