import { httpFailure } from '../fixtures/api-problem'
/**
 * 后台售后裁定接口的传输契约。
 *
 * 钉住：方法 + 路径 + 请求体（支持买家的说明可以不写，不写就不带请求体；驳回必须带理由；
 * 重新发起退款不带请求体）、不筛选时不把空串送上去，以及线上 number 形态的 id / 金额被归一成字符串。
 */
import {
  denyAfterSale,
  fetchAdminAfterSale,
  fetchAdminAfterSales,
  retryAfterSaleRefund,
  upholdAfterSale
} from '../../app/features/commerce/api/after-sale-admin'
import { ApiError, type Fetcher } from '../../app/services/http'

/** 线上形状：id 与金额刻意写成 number，验证映射层会字符串化。 */
function afterSaleWire(overrides: Record<string, unknown> = {}) {
  return {
    id: 501,
    orderId: 42,
    orderNo: 'EU20260922001',
    buyerUserId: 21,
    merchantId: 11,
    merchantName: '夜流的小铺',
    type: 'REFUND_ONLY',
    status: 'ESCALATED',
    reason: '一直没发货',
    resolutionNote: '已经发货了',
    dueAt: null,
    returnReceiverName: null,
    returnReceiverPhone: null,
    returnReceiverAddress: null,
    returnCarrier: null,
    returnTrackingNo: null,
    returnShippedAt: null,
    paymentMethod: 'CASH',
    refundAmount: 39.9,
    refundPoints: 0,
    createdAt: '2026-09-28T08:00:00Z',
    closedAt: null,
    ...overrides
  }
}

function refundWire(overrides: Record<string, unknown> = {}) {
  return {
    id: 9001,
    refundNo: 'RF20260930080000abcd1234',
    orderId: 42,
    orderNo: 'EU20260922001',
    afterSaleId: 501,
    payNo: 'PAY20260922001',
    channelTradeNo: '2026092222001412345678',
    method: 'CASH',
    amount: 39.9,
    points: null,
    status: 'FAILED',
    failureReason: '支付通道未配置',
    createdAt: '2026-09-30T08:00:00Z',
    finishedAt: '2026-09-30T08:00:01Z',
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

describe('admin after-sale api', () => {
  it('lists after-sales with the status filter and normalizes ids and amounts', async () => {
    const { calls, fetcher } = recordingFetcher(page([afterSaleWire()]))

    const result = await fetchAdminAfterSales({ status: 'ESCALATED', page: 2, size: 20 },
      { fetcher, apiBase: 'http://localhost:8080' })

    expect(calls[0]).toEqual({
      url: '/api/v1/admin/commerce/claims',
      options: {
        retry: false,
        baseURL: 'http://localhost:8080',
        credentials: 'include',
        query: { status: 'ESCALATED', page: 2, size: 20 }
      }
    })
    const first = result.content[0]!
    expect(first.id).toBe('501')
    expect(first.orderId).toBe('42')
    expect(first.merchantId).toBe('11')
    expect(first.refundAmount).toBe('39.9')
    expect(result.totalElements).toBe(1)
  })

  it('leaves the status out entirely to list every after-sale', async () => {
    const { calls, fetcher } = recordingFetcher(page([]))

    await fetchAdminAfterSales({ status: null, page: 1, size: 20 }, { fetcher })

    // 空串会被后端当成非法状态回 400，必须整个不带
    expect(calls[0]!.options.query).toEqual({ page: 1, size: 20 })
  })

  it('loads the detail with its timeline and refunds mapped', async () => {
    const { calls, fetcher } = recordingFetcher({
      afterSale: afterSaleWire(),
      timeline: [
        { from: null, to: 'REQUESTED', actor: 'BUYER', actorId: 7, note: '一直没发货', createdAt: '2026-09-28T08:00:00Z' },
        { from: 'REQUESTED', to: 'REJECTED', actor: 'MERCHANT', actorId: 3, note: '已经发货了', createdAt: '2026-09-28T09:00:00Z' }
      ],
      refunds: [refundWire(), refundWire({ id: 9000, afterSaleId: null, amount: '12.50' })]
    })

    const detail = await fetchAdminAfterSale('501', { fetcher })

    expect(calls[0]!.url).toBe('/api/v1/admin/commerce/claims/501')
    expect(detail.afterSale.id).toBe('501')
    expect(detail.timeline[1]!.actorId).toBe('3')
    expect(detail.refunds[0]!.id).toBe('9001')
    expect(detail.refunds[0]!.afterSaleId).toBe('501')
    expect(detail.refunds[0]!.amount).toBe('39.9')
    expect(detail.refunds[1]!.afterSaleId).toBeNull()
    expect(detail.refunds[1]!.amount).toBe('12.50')
  })

  it('upholds with a note in the body, or without any body when no note is given', async () => {
    const { calls, fetcher } = recordingFetcher(afterSaleWire({ status: 'REFUNDING' }))

    const result = await upholdAfterSale('501', '  核实属实  ', { fetcher })
    await upholdAfterSale('501', '   ', { fetcher })
    await upholdAfterSale('501', null, { fetcher })

    expect(result.status).toBe('REFUNDING')
    expect(calls[0]).toEqual({
      url: '/api/v1/admin/commerce/claims/501/uphold',
      options: { retry: false, method: 'POST', body: { note: '核实属实' }, headers: { 'X-EUFrame-CSRF': '1' }, credentials: 'include' }
    })
    // 后端的请求体是可选的：说明为空就整个不带
    expect(calls[1]!.options).not.toHaveProperty('body')
    expect(calls[2]!.options).not.toHaveProperty('body')
  })

  it('denies with the reason written to the buyer', async () => {
    const { calls, fetcher } = recordingFetcher(afterSaleWire({ status: 'CLOSED', resolutionNote: '商品已签收且无质量问题' }))

    const result = await denyAfterSale('501', '商品已签收且无质量问题', { fetcher })

    expect(calls[0]!.url).toBe('/api/v1/admin/commerce/claims/501/deny')
    expect(calls[0]!.options).toMatchObject({ method: 'POST', body: { note: '商品已签收且无质量问题' } })
    expect(result.status).toBe('CLOSED')
  })

  it('retries a failed refund without a body', async () => {
    const { calls, fetcher } = recordingFetcher(afterSaleWire({ status: 'REFUNDED' }))

    const result = await retryAfterSaleRefund('501', { fetcher })

    expect(calls[0]!.url).toBe('/api/v1/admin/commerce/claims/501/refund/retry')
    expect(calls[0]!.options).toMatchObject({ method: 'POST' })
    expect(calls[0]!.options).not.toHaveProperty('body')
    expect(result.status).toBe('REFUNDED')
  })

  it('surfaces the 409 for a refund that is still unknown, with its stable problem code', async () => {
    const fetcher = vi.fn(async () => (Promise.reject(httpFailure(409, "api.conflict", '')))) as unknown as Fetcher

    const error = await retryAfterSaleRefund('501', { fetcher }).catch((reason: unknown) => reason)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(409)
    expect((error as ApiError).code).toBe('api.conflict')
  })
})
