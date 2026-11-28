/**
 * 后台订单总览接口的传输契约。
 *
 * 钉住：列表的筛选参数（状态、店铺、订单号精确查找；空的一律不带）、详情里五样东西各自的映射
 * （订单与事件复用 order-mapping，售后与退款复用 after-sale-mapping，现金收款的 id 与金额在这里归一），
 * 以及「待退回的款项」挂在订单路径下。
 */
import {
  fetchAdminOrder,
  fetchAdminOrders,
  fetchRefundsDue
} from '../../app/features/commerce/api/order-admin'
import type { Fetcher } from '../../app/services/http'

function orderWire(overrides: Record<string, unknown> = {}) {
  return {
    id: 42,
    orderNo: 'EU20260922001',
    buyerUserId: 7,
    merchantId: 11,
    merchantName: '夜流的小铺',
    merchantAvatarUrl: null,
    status: 'REFUNDED',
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
    shipment: null,
    ...overrides
  }
}

function paymentWire(overrides: Record<string, unknown> = {}) {
  return {
    payNo: 'PAY20260922001',
    orderId: 42,
    status: 'PAID',
    amount: 39.9,
    channelTradeNo: '2026092222001412345678',
    paidAt: '2026-09-22T08:05:00Z',
    ...overrides
  }
}

function recordingFetcher<T>(data: T) {
  const calls: Array<{ url: string; options: Record<string, unknown> }> = []
  const fetcher = vi.fn(async (url: string, options: Record<string, unknown>) => {
    calls.push({ url, options })
    return { data }
  }) as unknown as Fetcher
  return { calls, fetcher }
}

function page(content: unknown[]) {
  return { content, totalElements: content.length, totalPages: 1, number: 0, size: 20 }
}

describe('admin order api', () => {
  it('lists orders by status and shop, mapping them like the buyer side does', async () => {
    const { calls, fetcher } = recordingFetcher(page([orderWire()]))

    const result = await fetchAdminOrders({ status: 'REFUNDED', merchantId: '11', page: 1, size: 20 }, { fetcher })

    expect(calls[0]!.url).toBe('/api/v1/admin/commerce/orders')
    expect(calls[0]!.options.query).toEqual({ status: 'REFUNDED', merchantId: '11', page: 1, size: 20 })
    expect(result.content[0]).toMatchObject({ id: '42', buyerUserId: '7', merchantId: '11', totalAmount: '39.9' })
    expect(result.content[0]!.lines[0]!.id).toBe('1001')
  })

  it('finds an exact order number and leaves empty conditions out', async () => {
    const { calls, fetcher } = recordingFetcher(page([orderWire()]))

    await fetchAdminOrders({ status: null, merchantId: '', orderNo: '  EU20260922001 ', page: 1, size: 20 }, { fetcher })
    await fetchAdminOrders({ orderNo: '   ', page: 1, size: 20 }, { fetcher })

    expect(calls[0]!.options.query).toEqual({ orderNo: 'EU20260922001', page: 1, size: 20 })
    expect(calls[1]!.options.query).toEqual({ page: 1, size: 20 })
  })

  it('loads the detail: order, timeline, cash payments, after-sales and refunds', async () => {
    const { calls, fetcher } = recordingFetcher({
      order: orderWire(),
      timeline: [
        { from: null, to: 'PENDING_PAYMENT', actor: 'BUYER', actorId: 7, note: null, createdAt: '2026-09-22T08:00:00Z' },
        { from: 'PAID', to: 'PAID', actor: 'SYSTEM', actorId: null, note: '收到了没能入账的付款', createdAt: '2026-09-22T09:00:00Z' }
      ],
      payments: [paymentWire(), paymentWire({ payNo: 'PAY20260922002', status: 'UNAPPLIED', amount: '39.90' })],
      afterSales: [{
        id: 501, orderId: 42, orderNo: 'EU20260922001', buyerUserId: 7, merchantId: 11, merchantName: '夜流的小铺',
        type: 'REFUND_ONLY', status: 'REFUNDED', reason: '不想要了', resolutionNote: null, dueAt: null,
        returnReceiverName: null, returnReceiverPhone: null, returnReceiverAddress: null, returnCarrier: null,
        returnTrackingNo: null, returnShippedAt: null, paymentMethod: 'CASH', refundAmount: 39.9, refundPoints: 0,
        createdAt: '2026-09-23T08:00:00Z', closedAt: '2026-09-23T09:00:00Z'
      }],
      refunds: [{
        id: 9001, refundNo: 'RF1', orderId: 42, orderNo: 'EU20260922001', afterSaleId: 501, payNo: 'PAY20260922001',
        channelTradeNo: '2026092222001412345678', method: 'CASH', amount: 39.9, points: null, status: 'SUCCEEDED',
        failureReason: null, createdAt: '2026-09-23T09:00:00Z', finishedAt: '2026-09-23T09:00:01Z'
      }]
    })

    const detail = await fetchAdminOrder('42', { fetcher })

    expect(calls[0]!.url).toBe('/api/v1/admin/commerce/orders/42')
    expect(detail.order.id).toBe('42')
    expect(detail.timeline[0]!.actorId).toBe('7')
    expect(detail.timeline[1]!.actorId).toBeNull()
    expect(detail.payments[0]).toEqual({
      payNo: 'PAY20260922001', orderId: '42', status: 'PAID', amount: '39.9',
      channelTradeNo: '2026092222001412345678', paidAt: '2026-09-22T08:05:00Z'
    })
    expect(detail.payments[1]!.amount).toBe('39.90')
    expect(detail.afterSales[0]).toMatchObject({ id: '501', orderId: '42', refundAmount: '39.9' })
    expect(detail.refunds[0]).toMatchObject({ id: '9001', afterSaleId: '501', amount: '39.9' })
  })

  it('lists the payments due to be returned under the orders path', async () => {
    const { calls, fetcher } = recordingFetcher(page([paymentWire({ status: 'UNAPPLIED' })]))

    const result = await fetchRefundsDue({ page: 2, size: 20 }, { fetcher })

    expect(calls[0]!.url).toBe('/api/v1/admin/commerce/orders/refunds/pending')
    expect(calls[0]!.options.query).toEqual({ page: 2, size: 20 })
    expect(result.content[0]).toMatchObject({ orderId: '42', status: 'UNAPPLIED', amount: '39.9' })
  })
})
