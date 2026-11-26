/**
 * 商户订单接口的传输契约。
 *
 * 重点钉两件事：
 *   ① 与买家侧共用同一份 OrderView 映射（order-mapping），所以 id/金额归一化行为必须一致；
 *   ② 不传 status 时不能把空串送上去——后端会把空串当成非法状态回 400。
 */
import {
  fetchMerchantOrderDetail,
  fetchMerchantOrderSummary,
  fetchMerchantOrders,
  shipMerchantOrder
} from '../../app/features/commerce/api/merchant-order'
import type { Fetcher } from '../../app/services/http'

/** 线上形状：id 与金额刻意写成 number，验证映射层会字符串化。 */
function orderWire(overrides: Record<string, unknown> = {}) {
  return {
    id: 42,
    orderNo: 'EU20260922001',
    buyerUserId: 7,
    merchantId: 11,
    merchantName: '夜流的小铺',
    status: 'PAID',
    paymentMethod: 'CASH',
    totalAmount: 39.9,
    totalPoints: 0,
    paidAt: '2026-09-22T08:05:00Z',
    cancelledAt: null,
    cancelReason: null,
    createdAt: '2026-09-22T08:00:00Z',
    lines: [{
      id: 1001,
      productId: 31,
      skuId: 21,
      productTitle: '亚克力立牌',
      skuName: '标准款',
      unitPriceAmount: 39.9,
      unitPricePoints: null,
      quantity: 1,
      lineTotalAmount: 39.9,
      lineTotalPoints: 0
    }],
    shipment: {
      receiverName: '阿绫',
      receiverPhone: '13800000000',
      province: '浙江省',
      city: '杭州市',
      district: '西湖区',
      detail: '文三路 100 号',
      postalCode: '310012',
      carrier: null,
      trackingNo: null,
      shippedAt: null,
      merchantNote: null,
      confirmedAt: null
    },
    ...overrides
  }
}

function recordingFetcher<T>(data: T) {
  const calls: Array<{ url: string; options: unknown }> = []
  const fetcher = vi.fn(async (url: string, options: unknown) => {
    calls.push({ url, options })
    return { code: 200, data }
  }) as unknown as Fetcher
  return { calls, fetcher }
}

function page(content: unknown[]) {
  return { content, totalElements: content.length, totalPages: 1, number: 0, size: 20 }
}

describe('merchant order api', () => {
  it('fetchMerchantOrders normalizes ids and amounts like the buyer side does', async () => {
    const { calls, fetcher } = recordingFetcher(
      page([{ order: orderWire(), buyerName: '阿绫', buyerAvatarUrl: ' /api/content/media-assets/88/content ' }]))

    const result = await fetchMerchantOrders({ status: 'PAID', page: 1, size: 20 }, { fetcher })

    expect(calls[0]?.url).toBe('/api/commerce/merchant/orders')
    expect((calls[0]?.options as { query: Record<string, unknown> }).query)
      .toEqual({ status: 'PAID', page: 1, size: 20 })
    const first = result.content[0]!
    expect(first.order.id).toBe('42')
    expect(first.order.merchantId).toBe('11')
    expect(first.order.totalAmount).toBe('39.9')
    expect(first.order.lines[0]?.id).toBe('1001')
    expect(first.buyerName).toBe('阿绫')
    expect(first.buyerAvatarUrl).toBe('/api/content/media-assets/88/content')
    // 发货信息按原样透传：里面没有 id 也没有金额
    expect(first.order.shipment?.receiverName).toBe('阿绫')
  })

  it('omits the status parameter entirely when no filter is picked', async () => {
    // 空串会被后端当成非法状态回 400，所以必须是 undefined 而不是 ''
    const { calls, fetcher } = recordingFetcher(page([]))

    await fetchMerchantOrders({ status: null, page: 1, size: 20 }, { fetcher })

    expect((calls[0]?.options as { query: Record<string, unknown> }).query.status).toBeUndefined()
  })

  it('fetchMerchantOrderDetail carries the audit trail', async () => {
    const { calls, fetcher } = recordingFetcher({
      order: { order: orderWire(), buyerName: '阿绫' },
      events: [{ from: null, to: 'PENDING_PAYMENT', actor: 'BUYER', actorId: 7, note: null, createdAt: '2026-09-22T08:00:00Z' }]
    })

    const detail = await fetchMerchantOrderDetail('42', { fetcher })

    expect(calls[0]?.url).toBe('/api/commerce/merchant/orders/42')
    expect(detail.order.order.orderNo).toBe('EU20260922001')
    expect(detail.events[0]?.actorId).toBe('7')
  })

  it('fetchMerchantOrderSummary GETs the to-do counts', async () => {
    const { calls, fetcher } = recordingFetcher(
      { PENDING_PAYMENT: 1, PAID: 2, SHIPPED: 0, FULFILLED: 5, CANCELLED: 0 })

    const summary = await fetchMerchantOrderSummary({ fetcher })

    expect(calls[0]?.url).toBe('/api/commerce/merchant/orders/summary')
    expect(summary.PAID).toBe(2)
    expect(summary.SHIPPED).toBe(0)
  })

  it('shipMerchantOrder POSTs the carrier and tracking number', async () => {
    const { calls, fetcher } = recordingFetcher(orderWire({ status: 'SHIPPED' }))

    const shipped = await shipMerchantOrder(
      '42', { carrier: '顺丰速运', trackingNo: 'SF1234567890', note: null }, { fetcher })

    expect(calls[0]).toMatchObject({
      url: '/api/commerce/merchant/orders/42/ship',
      options: { method: 'POST', body: { carrier: '顺丰速运', trackingNo: 'SF1234567890', note: null } }
    })
    expect(shipped.status).toBe('SHIPPED')
  })
})
