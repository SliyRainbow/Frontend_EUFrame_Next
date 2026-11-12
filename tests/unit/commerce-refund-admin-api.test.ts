/**
 * 后台退款核对接口的传输契约。
 *
 * 钉住：两种待处理的退款按 status 查；核对结论的请求体是 {refunded, note}；
 * 手动退回按支付单号走 unapplied-payments 子路径、不带请求体；
 * 「这笔钱后来又发起过退款」的 409 把后端的 messageKey 原样带给页面。
 */
import {
  fetchAdminRefunds,
  resolveRefund,
  returnUnappliedPayment
} from '../../app/features/commerce/api/refund-admin'
import { ApiError, type Fetcher } from '../../app/services/http'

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
    status: 'UNKNOWN',
    failureReason: '通道请求超时',
    createdAt: '2026-09-30T08:00:00Z',
    finishedAt: null,
    ...overrides
  }
}

function recordingFetcher<T>(data: T) {
  const calls: Array<{ url: string; options: Record<string, unknown> }> = []
  const fetcher = vi.fn(async (url: string, options: Record<string, unknown>) => {
    calls.push({ url, options })
    return { code: 200, data }
  }) as unknown as Fetcher
  return { calls, fetcher }
}

function page(content: unknown[]) {
  return { content, totalElements: content.length, totalPages: 1, number: 0, size: 20 }
}

describe('admin refund api', () => {
  it('lists refunds that need a person by status and normalizes ids and amounts', async () => {
    const { calls, fetcher } = recordingFetcher(page([refundWire(), refundWire({ id: 9002, afterSaleId: null })]))

    const result = await fetchAdminRefunds({ status: 'UNKNOWN', page: 1, size: 20 }, { fetcher, apiBase: '/backend' })

    expect(calls[0]).toEqual({
      url: '/api/admin/commerce/refunds',
      options: { retry: false, baseURL: '/backend', credentials: 'include', query: { status: 'UNKNOWN', page: 1, size: 20 } }
    })
    expect(result.content[0]).toMatchObject({ id: '9001', orderId: '42', afterSaleId: '501', amount: '39.9' })
    // 退回没能入账的现金不属于任何售后
    expect(result.content[1]!.afterSaleId).toBeNull()
  })

  it('records a checked outcome with the evidence', async () => {
    const { calls, fetcher } = recordingFetcher(refundWire({ status: 'SUCCEEDED', finishedAt: '2026-09-30T09:00:00Z' }))

    const result = await resolveRefund('9001', { refunded: true, note: '通道后台有退款记录 09-30 08:00' }, { fetcher })

    expect(calls[0]).toEqual({
      url: '/api/admin/commerce/refunds/9001/resolve',
      options: {
        retry: false,
        method: 'POST',
        body: { refunded: true, note: '通道后台有退款记录 09-30 08:00' },
        headers: { 'X-EUFrame-CSRF': '1' },
        credentials: 'include'
      }
    })
    expect(result.status).toBe('SUCCEEDED')
    expect(result.id).toBe('9001')
  })

  it('passes the superseded 409 through with the backend message key', async () => {
    const fetcher = vi.fn(async () => ({
      code: 409,
      message: '这笔钱之后又发起过退款（RF2），不能再把这一笔记为已退',
      messageKey: 'commerce.refund.superseded',
      data: null
    })) as unknown as Fetcher

    const error = await resolveRefund('9001', { refunded: true, note: '手工退了' }, { fetcher })
      .catch((reason: unknown) => reason)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).code).toBe(409)
    expect((error as ApiError).messageKey).toBe('commerce.refund.superseded')
  })

  it('returns an unapplied payment by its payment number without a body', async () => {
    const { calls, fetcher } = recordingFetcher(refundWire({ afterSaleId: null, status: 'SUCCEEDED', amount: '12.50' }))

    const result = await returnUnappliedPayment('PAY/2026 001', { fetcher })

    // 支付单号进路径要编码
    expect(calls[0]!.url).toBe('/api/admin/commerce/refunds/unapplied-payments/PAY%2F2026%20001')
    expect(calls[0]!.options).toMatchObject({ method: 'POST', headers: { 'X-EUFrame-CSRF': '1' } })
    expect(calls[0]!.options).not.toHaveProperty('body')
    expect(result).toMatchObject({ afterSaleId: null, amount: '12.50', status: 'SUCCEEDED' })
  })
})
