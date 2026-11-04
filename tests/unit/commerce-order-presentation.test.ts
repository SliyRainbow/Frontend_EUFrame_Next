/**
 * 订单的展示口径：金额怎么拆（商品、满减、运费）与运单号查询链接。
 *
 * 钉住：付清了的单按实际付款方式写、没付的写能付的那几种（与合计同一口径）；满减只在用现金付时有，
 * 没付又能用积分付的单要写明「现金支付时」；包邮不写 0；运单号只当查询参数编码，拼不出别的地址。
 */
import type { Order, OrderLine, PaymentMethod } from '../../app/features/commerce/model/order'
import { orderChargeLabels, trackingQueryUrl } from '../../app/features/commerce/presentation/order'

const t = (key: string, values: Record<string, unknown> = {}) => {
  if (key === 'pages.market.card.money') return `¥${String(values.amount)}`
  if (key === 'pages.market.card.points') return `${String(values.points)} 积分`
  if (key === 'pages.market.card.priceSeparator') return ' 或 '
  return key
}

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

describe('order charge labels', () => {
  it('writes a paid order in the currency it was paid with', () => {
    expect(orderChargeLabels(order('BALANCE'), t)).toEqual({
      goods: '¥104.00', discount: '¥10.00', discountCashOnly: false, shipping: '¥8.00'
    })
    // 积分付的单没有满减，运费按积分
    expect(orderChargeLabels(order('POINTS'), t)).toEqual({
      goods: '1040 积分', discount: null, discountCashOnly: false, shipping: '80 积分'
    })
  })

  it('lists both ways to pay for an unpaid dual-priced order and says the discount needs cash', () => {
    expect(orderChargeLabels(order(null), t)).toEqual({
      goods: '¥104.00 或 1040 积分', discount: '¥10.00', discountCashOnly: true, shipping: '¥8.00 或 80 积分'
    })
  })

  it('reads no shipping as free shipping and an older order without charges as goods only', () => {
    const legacy = order('CASH', { shippingAmount: '0', shippingPoints: 0, discountAmount: '0' })
    expect(orderChargeLabels(legacy, t)).toEqual({ goods: '¥104.00', discount: null, discountCashOnly: false, shipping: null })
    // 积分运费照收、现金包邮：用现金付的单就是包邮
    expect(orderChargeLabels(order('CASH', { shippingAmount: '0' }), t).shipping).toBeNull()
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
