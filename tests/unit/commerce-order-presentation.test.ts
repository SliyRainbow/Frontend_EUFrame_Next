/**
 * 订单的展示口径：金额怎么拆（商品、满减、运费）与运单号查询链接。
 *
 * 钉住：付清了的单按实际付款方式写、没付的写能付的那几种（与合计同一口径）；满减只在用现金付时有，
 * 没付又能用积分付的单要写明「现金支付时」；包邮不写 0；运单号只当查询参数编码，拼不出别的地址。
 */
import type { Order, OrderLine, OrderStatus, PaymentMethod } from '../../app/features/commerce/model/order'
import {
  adminRefundValueLabel,
  orderChargePrices,
  orderStatusLabel,
  trackingQueryUrl
} from '../../app/features/commerce/presentation/order'

function line(overrides: Partial<OrderLine> = {}): OrderLine {
  return {
    id: '1', productId: '2', skuId: '3', productTitle: '抱枕', skuName: '大号', unitPriceAmount: '52.00',
    unitPricePoints: 520, quantity: 2, lineTotalAmount: '104.00', lineTotalPoints: 1040, ...overrides
  }
}

function order(paymentMethod: PaymentMethod | null, overrides: Partial<Order> = {}): Order {
  return {
    id: '42', orderNo: 'EU1', buyerUserId: '7', merchantId: '11', merchantName: '夜流的小铺', merchantAvatarUrl: null,
    status: paymentMethod === null ? 'PENDING_PAYMENT' : 'PAID', paymentMethod,
    totalAmount: '102.00', totalPoints: 1120, shippingAmount: '8.00', shippingPoints: 80, discountAmount: '10.00',
    paidAt: null, cancelledAt: null, cancelReason: null, createdAt: '2026-10-04T08:00:00Z',
    lines: [line()], shipment: null, ...overrides
  }
}

describe('order charge prices', () => {
  it('writes a paid order in the currency it was paid with', () => {
    expect(orderChargePrices(order('BALANCE'))).toEqual({
      goods: { amount: '104.00', points: null },
      discount: { amount: '10.00', points: null },
      discountCashOnly: false,
      shipping: { amount: '8.00', points: null }
    })
    // 积分付的单没有满减，运费按积分
    expect(orderChargePrices(order('POINTS'))).toEqual({
      goods: { amount: null, points: 1040 },
      discount: null,
      discountCashOnly: false,
      shipping: { amount: null, points: 80 }
    })
  })

  it('lists both ways to pay for an unpaid dual-priced order and says the discount needs cash', () => {
    expect(orderChargePrices(order(null))).toEqual({
      goods: { amount: '104.00', points: 1040 },
      discount: { amount: '10.00', points: null },
      discountCashOnly: true,
      shipping: { amount: '8.00', points: 80 }
    })
  })

  it('reads no shipping as free shipping and an older order without charges as goods only', () => {
    const legacy = order('CASH', { shippingAmount: '0', shippingPoints: 0, discountAmount: '0' })
    expect(orderChargePrices(legacy)).toEqual({
      goods: { amount: '104.00', points: null },
      discount: null,
      discountCashOnly: false,
      shipping: null
    })
    // 积分运费照收、现金包邮：用现金付的单就是包邮
    expect(orderChargePrices(order('CASH', { shippingAmount: '0' })).shipping).toBeNull()
  })
})

describe('tracking query url', () => {
  it('links a tracking number to the query page, encoded as a parameter', () => {
    expect(trackingQueryUrl('SF1234567890')).toBe('https://www.kuaidi100.com/chaxun?nu=SF1234567890')
    expect(trackingQueryUrl(' SF1 ')).toBe('https://www.kuaidi100.com/chaxun?nu=SF1')
    // 单号是自由文本：怎么填都只是查询参数
    expect(trackingQueryUrl('a&b=c/../x')).toBe('https://www.kuaidi100.com/chaxun?nu=a%26b%3Dc%2F..%2Fx')
    expect(trackingQueryUrl('')).toBeNull()
    expect(trackingQueryUrl(null)).toBeNull()
  })
})

describe('orderStatusLabel', () => {
  it('translates every order status using its lowercase i18n key', () => {
    const t = (key: string) => key
    const statuses: OrderStatus[] = [
      'PENDING_PAYMENT',
      'PAID',
      'SHIPPED',
      'FULFILLED',
      'CANCELLED',
      'REFUNDED'
    ]
    for (const status of statuses) {
      expect(orderStatusLabel(status, t)).toBe(`pages.orders.status.${status.toLowerCase()}`)
    }
  })
})

describe('adminRefundValueLabel', () => {
  const t = (key: string, values?: Record<string, unknown>) =>
    values ? `${key}:${JSON.stringify(values)}` : key
  const formatMoney = (value: string | null) => `¥${value ?? '0.00'}`

  it('formats points refunds using admin.commerce.points', () => {
    expect(adminRefundValueLabel({ method: 'POINTS', points: 320, amount: null }, formatMoney, t))
      .toBe('admin.commerce.points:{"points":320}')
  })

  it('defaults points to 0 when method is POINTS but points is null', () => {
    expect(adminRefundValueLabel({ method: 'POINTS', points: null, amount: null }, formatMoney, t))
      .toBe('admin.commerce.points:{"points":0}')
  })

  it('formats as points when points is non-null even if method is not POINTS', () => {
    expect(adminRefundValueLabel({ method: 'BALANCE', points: 150, amount: '10.00' }, formatMoney, t))
      .toBe('admin.commerce.points:{"points":150}')
  })

  it('formats cash and balance refunds using formatMoney', () => {
    expect(adminRefundValueLabel({ method: 'CASH', points: null, amount: '88.50' }, formatMoney, t))
      .toBe('¥88.50')
    expect(adminRefundValueLabel({ method: 'BALANCE', points: null, amount: '12.00' }, formatMoney, t))
      .toBe('¥12.00')
    expect(adminRefundValueLabel({ method: 'CASH', points: null, amount: null }, formatMoney, t))
      .toBe('¥0.00')
  })
})
