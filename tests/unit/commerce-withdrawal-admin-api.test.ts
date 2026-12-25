import { httpFailure } from '../fixtures/api-problem'
/**
 * 后台提现打款台接口的传输契约。
 *
 * 钉住：列表按 status / page / size 查；「开始打款」是不带请求体的 POST（它同时认领，所以不是 GET），
 * 回来的户名与完整账号原样交给调用方、提现本身归一化；登记打款的请求体是 {paymentReference}，
 * 驳回的是 {reason}；id 进路径要编码；409 / 404 算「页面过时了」，400（没填）不算。
 */
import {
  fetchAdminWithdrawals,
  isAdminWithdrawalStale,
  markWithdrawalPaid,
  rejectWithdrawal,
  startWithdrawalPayout
} from '../../app/features/commerce/api/withdrawalAdmin'
import { ApiError, type Fetcher } from '../../app/services/http'

function withdrawalWire(overrides: Record<string, unknown> = {}) {
  return {
    id: 7001,
    withdrawalNo: 'WD20261003080000abcd',
    merchantId: 11,
    merchantName: '夜流的小铺',
    amount: 275.5,
    status: 'REQUESTED',
    payoutMethod: 'ALIPAY',
    accountMask: '**** 6789',
    bankName: null,
    requestedAt: '2026-10-03T08:00:00Z',
    handledBy: null,
    processingAt: null,
    closedAt: null,
    paymentReference: null,
    rejectReason: null,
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

describe('admin withdrawal api', () => {
  it('lists withdrawals by status and normalizes ids, amounts and the handler', async () => {
    const { calls, fetcher } = recordingFetcher(page([
      withdrawalWire(),
      withdrawalWire({ id: 7002, status: 'PROCESSING', handledBy: 1, processingAt: '2026-10-03T09:00:00Z' })
    ]))

    const result = await fetchAdminWithdrawals({ status: 'REQUESTED', page: 2, size: 20 }, { fetcher, apiBase: '/backend' })

    expect(calls[0]).toEqual({
      url: '/api/v1/admin/commerce/withdrawals',
      options: { retry: false, baseURL: '/backend', credentials: 'include', query: { status: 'REQUESTED', page: 2, size: 20 } }
    })
    expect(result.content[0]).toMatchObject({ id: '7001', merchantId: '11', amount: '275.5', handledBy: null })
    expect(result.content[1]).toMatchObject({ id: '7002', handledBy: '1', status: 'PROCESSING' })
    expect(result.totalElements).toBe(2)
  })

  it('starts a payout with a bodiless POST and hands back the full account untouched', async () => {
    const { calls, fetcher } = recordingFetcher({
      withdrawal: withdrawalWire({ status: 'PROCESSING', handledBy: 1, processingAt: '2026-10-03T09:00:00Z' }),
      holderName: '张三',
      accountNo: '13800006789'
    })

    const payout = await startWithdrawalPayout('7001', { fetcher })

    expect(calls[0]!.url).toBe('/api/v1/admin/commerce/withdrawals/7001/payout')
    expect(calls[0]!.options).toMatchObject({ method: 'POST', headers: { 'X-EUFrame-CSRF': '1' }, credentials: 'include' })
    expect(calls[0]!.options).not.toHaveProperty('body')
    expect(payout.holderName).toBe('张三')
    expect(payout.accountNo).toBe('13800006789')
    expect(payout.withdrawal).toMatchObject({ id: '7001', handledBy: '1', status: 'PROCESSING', amount: '275.5' })
  })

  it('records the payment reference and the rejection reason in their own bodies', async () => {
    const paid = recordingFetcher(withdrawalWire({ status: 'PAID', handledBy: 1, paymentReference: '2026100322001', closedAt: '2026-10-03T10:00:00Z' }))
    const rejected = recordingFetcher(withdrawalWire({ status: 'REJECTED', handledBy: 2, rejectReason: '户名与实名不符' }))

    const marked = await markWithdrawalPaid('7001', '2026100322001', { fetcher: paid.fetcher })
    const refused = await rejectWithdrawal('7001', '户名与实名不符', { fetcher: rejected.fetcher })

    expect(paid.calls[0]).toEqual({
      url: '/api/v1/admin/commerce/withdrawals/7001/paid',
      options: {
        retry: false,
        method: 'POST',
        body: { paymentReference: '2026100322001' },
        headers: { 'X-EUFrame-CSRF': '1' },
        credentials: 'include'
      }
    })
    expect(marked).toMatchObject({ status: 'PAID', paymentReference: '2026100322001', handledBy: '1' })
    expect(rejected.calls[0]!.url).toBe('/api/v1/admin/commerce/withdrawals/7001/reject')
    expect(rejected.calls[0]!.options.body).toEqual({ reason: '户名与实名不符' })
    expect(refused).toMatchObject({ status: 'REJECTED', rejectReason: '户名与实名不符', handledBy: '2' })
  })

  it('encodes the withdrawal id in the path', async () => {
    const { calls, fetcher } = recordingFetcher(withdrawalWire({ status: 'REJECTED' }))

    await rejectWithdrawal('70/01', '不能打款', { fetcher })

    expect(calls[0]!.url).toBe('/api/v1/admin/commerce/withdrawals/70%2F01/reject')
  })

  it('passes the taken-by-other 409 through and counts 409 and 404 as a stale page, not 400', async () => {
    const fetcher = vi.fn(async () => (Promise.reject(httpFailure(409, 'commerce.withdrawal.taken_by_other', '这笔提现正由管理员 #2 打款，只有这位管理员能登记打款或驳回')))) as unknown as Fetcher

    const error = await markWithdrawalPaid('7001', 'X1', { fetcher }).catch((reason: unknown) => reason)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).code).toBe('commerce.withdrawal.taken_by_other')
    expect(isAdminWithdrawalStale(error)).toBe(true)
    expect(isAdminWithdrawalStale(new ApiError(404, '提现记录不存在'))).toBe(true)
    expect(isAdminWithdrawalStale(new ApiError(400, '请填写打款流水号或备注'))).toBe(false)
    expect(isAdminWithdrawalStale(new Error('offline'))).toBe(false)
  })
})
