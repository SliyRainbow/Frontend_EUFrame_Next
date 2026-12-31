import { apiProblem } from '../fixtures/api-problem'
/**
 * 店主资金接口的传输契约。
 *
 * 钉住：路径与方法、分页参数（页码 1 起）、映射（id 与金额字符串化，与平台侧共用 settlement-mapping）；
 * 收款账户没设时是 null 而不是错误；保存整份替换、支付宝不送开户行；提现金额照十进制字符串送
 * （去掉首尾空白），不转成 number；撤回打到那一笔的 cancel 动作；失败时带上各自的兜底文案键；
 * 哪些错误算「页面过时」（要重拉）。
 */
import {
  cancelWithdrawal,
  fetchPayoutAccount,
  fetchSettlements,
  fetchSettlementSummary,
  fetchWithdrawalPolicy,
  fetchWithdrawals,
  isMerchantWithdrawalStale,
  requestWithdrawal,
  savePayoutAccount
} from '../../app/features/commerce/api/merchantFinance'
import { ApiError, type FetchOptions, type Fetcher } from '../../app/services/http'

function recordingFetcher<T>(data: T) {
  const calls: Array<{ url: string, options: FetchOptions }> = []
  const fetcher = vi.fn(async (url: string, options: FetchOptions) => {
    calls.push({ url, options })
    return { data }
  }) as unknown as Fetcher
  return { calls, fetcher }
}

/** 后端 PageResult 的全部字段；映射只动 content。 */
function page(content: unknown[], overrides: Record<string, unknown> = {}) {
  return {
    content, totalElements: content.length, totalPages: 1, number: 0, size: 20,
    first: true, last: true, empty: content.length === 0, numberOfElements: content.length, ...overrides
  }
}

/** 线上形状：id 与金额刻意写成 number，验证映射层会字符串化。 */
function withdrawalWire(overrides: Record<string, unknown> = {}) {
  return {
    id: 501, withdrawalNo: 'WD20261003080000abcd1234', amount: 120.5, status: 'REQUESTED', payoutMethod: 'ALIPAY',
    accountMask: '**** 6789', bankName: null, requestedAt: '2026-10-03T08:00:00Z', processingAt: null, closedAt: null,
    paymentReference: null, rejectReason: null, ...overrides
  }
}

describe('merchant finance api', () => {
  it('fetchSettlementSummary GETs the overview and turns every amount into a string', async () => {
    const { calls, fetcher } = recordingFetcher({
      settledNetAmount: 475, settledCommissionAmount: 25, settledPoints: 800, settledOrders: 3, pendingAmount: 79.8,
      pendingPoints: 600, withdrawingAmount: 0, withdrawnAmount: 200, availableAmount: 275
    })

    const funds = await fetchSettlementSummary({ fetcher })

    expect(calls[0]?.url).toBe('/api/v1/commerce/merchant/settlements/summary')
    expect(calls[0]?.options.method).toBeUndefined()
    expect(calls[0]?.options.credentials).toBe('include')
    expect(funds).toEqual({
      settledNetAmount: '475', settledCommissionAmount: '25', settledPoints: 800, settledOrders: 3, pendingAmount: '79.8',
      pendingPoints: 600, withdrawingAmount: '0', withdrawnAmount: '200', availableAmount: '275'
    })
  })

  it('fetchSettlements asks for a 1-based page and keeps money and points settlements apart', async () => {
    const { calls, fetcher } = recordingFetcher(page([
      { id: 1, orderId: 9, orderNo: '202610010001', paymentMethod: 'BALANCE', grossAmount: 100, shippingAmount: 8,
        commissionRate: 0.05,
        commissionAmount: 5, netAmount: 95, points: null, settledAt: '2026-10-01T08:00:00Z' },
      { id: 2, orderId: 10, orderNo: '202610010002', paymentMethod: 'POINTS', grossAmount: null, shippingAmount: null,
        commissionRate: null,
        commissionAmount: null, netAmount: null, points: 600, settledAt: '2026-10-02T08:00:00Z' }
    ], { totalElements: 41, totalPages: 3, number: 1 }))

    const result = await fetchSettlements({ page: 2, size: 20 }, { fetcher })

    expect(calls[0]?.url).toBe('/api/v1/commerce/merchant/settlements')
    expect(calls[0]?.options.query).toEqual({ page: 2, size: 20 })
    expect(result).toMatchObject({ totalElements: 41, totalPages: 3, number: 1 })
    expect(result.content[0]).toEqual({
      id: '1', orderId: '9', orderNo: '202610010001', paymentMethod: 'BALANCE', grossAmount: '100', shippingAmount: '8',
      commissionRate: '0.05',
      commissionAmount: '5', netAmount: '95', points: null, settledAt: '2026-10-01T08:00:00Z'
    })
    expect(result.content[1]).toMatchObject({ id: '2', orderId: '10', grossAmount: null, netAmount: null, points: 600 })
  })

  it('fetchPayoutAccount reads "not set yet" as null rather than an error', async () => {
    const none = recordingFetcher(null)
    expect(await fetchPayoutAccount({ fetcher: none.fetcher })).toBeNull()
    expect(none.calls[0]?.url).toBe('/api/v1/commerce/merchant/payout')

    const account = { method: 'BANK_CARD', holderName: '张*', accountMask: '**** 1234', bankName: '招商银行杭州分行' }
    expect(await fetchPayoutAccount({ fetcher: recordingFetcher(account).fetcher })).toEqual(account)
  })

  it('savePayoutAccount PUTs the whole account and keeps the bank only for a bank card', async () => {
    const saved = { method: 'ALIPAY', holderName: '张*', accountMask: '**** 1234', bankName: null }
    const alipay = recordingFetcher(saved)

    const result = await savePayoutAccount(
      // 从银行卡切回支付宝时表单里可能残留开户行，接口层应置为 null
      { method: 'ALIPAY', holderName: '张三', accountNo: '13800001234', bankName: '招商银行', currentPassword: 'FixturePassword1234' },
      { fetcher: alipay.fetcher }
    )

    expect(alipay.calls[0]).toMatchObject({
      url: '/api/v1/commerce/merchant/payout',
      options: {
        method: 'PUT',
        body: {
          method: 'ALIPAY',
          holderName: '张三',
          accountNo: '13800001234',
          bankName: null,
          currentPassword: 'FixturePassword1234'
        }
      }
    })
    // 写操作带 CSRF 头
    expect(alipay.calls[0]?.options.headers).toMatchObject({ 'X-EUFrame-CSRF': '1' })
    expect(result).toEqual(saved)

    const bank = recordingFetcher({ ...saved, method: 'BANK_CARD', bankName: '招商银行' })
    await savePayoutAccount(
      { method: 'BANK_CARD', holderName: '张三', accountNo: '6225 8888 1234', bankName: '招商银行', currentPassword: 'FixturePassword1234' },
      { fetcher: bank.fetcher }
    )
    expect(bank.calls[0]?.options.body).toEqual({
      method: 'BANK_CARD',
      holderName: '张三',
      accountNo: '6225 8888 1234',
      bankName: '招商银行',
      currentPassword: 'FixturePassword1234'
    })
  })

  it('fetchWithdrawalPolicy turns the minimum into a string', async () => {
    const { calls, fetcher } = recordingFetcher({ minAmount: 100 })

    expect(await fetchWithdrawalPolicy({ fetcher })).toEqual({ minAmount: '100' })
    expect(calls[0]?.url).toBe('/api/v1/commerce/merchant/withdrawals/policy')
  })

  it('fetchWithdrawals asks for a 1-based page and maps ids and amounts', async () => {
    const { calls, fetcher } = recordingFetcher(page([
      withdrawalWire(),
      withdrawalWire({ id: 502, status: 'PAID', amount: 200, payoutMethod: 'BANK_CARD', bankName: '招商银行',
        processingAt: '2026-10-03T09:00:00Z', closedAt: '2026-10-03T10:00:00Z', paymentReference: 'BANK-0001' })
    ]))

    const result = await fetchWithdrawals({ page: 1, size: 20 }, { fetcher })

    expect(calls[0]?.url).toBe('/api/v1/commerce/merchant/withdrawals')
    expect(calls[0]?.options.query).toEqual({ page: 1, size: 20 })
    expect(result.content[0]).toMatchObject({ id: '501', amount: '120.5', status: 'REQUESTED', accountMask: '**** 6789' })
    expect(result.content[1]).toMatchObject({ id: '502', amount: '200', bankName: '招商银行', paymentReference: 'BANK-0001' })
  })

  it('requestWithdrawal POSTs the amount as the trimmed decimal string, never as a number', async () => {
    const { calls, fetcher } = recordingFetcher(withdrawalWire())

    const created = await requestWithdrawal(' 120.50 ', { fetcher })

    expect(calls[0]).toMatchObject({ url: '/api/v1/commerce/merchant/withdrawals', options: { method: 'POST' } })
    expect(calls[0]?.options.body).toEqual({ amount: '120.50' })
    expect(typeof (calls[0]?.options.body as { amount: unknown }).amount).toBe('string')
    expect(created).toMatchObject({ id: '501', amount: '120.5' })
  })

  it('cancelWithdrawal POSTs to the cancel action of that withdrawal', async () => {
    const { calls, fetcher } = recordingFetcher(withdrawalWire({ status: 'CANCELLED', closedAt: '2026-10-03T08:30:00Z' }))

    const cancelled = await cancelWithdrawal('501', { fetcher })

    expect(calls[0]).toMatchObject({ url: '/api/v1/commerce/merchant/withdrawals/501/cancel', options: { method: 'POST' } })
    expect(calls[0]?.options.body).toBeUndefined()
    expect(cancelled).toMatchObject({ id: '501', status: 'CANCELLED' })
  })

  it('falls back to its own message key when a request fails', async () => {
    const failing = (vi.fn(async () => { throw new Error('offline') }) as unknown) as Fetcher
    const calls: Array<[string, () => Promise<unknown>]> = [
      ['fetchSettlementSummary', () => fetchSettlementSummary({ fetcher: failing })],
      ['fetchSettlements', () => fetchSettlements({ page: 1, size: 20 }, { fetcher: failing })],
      ['fetchPayoutAccount', () => fetchPayoutAccount({ fetcher: failing })],
      ['savePayoutAccount', () => savePayoutAccount(
        { method: 'ALIPAY', holderName: '张三', accountNo: '13800001234', bankName: null, currentPassword: 'FixturePassword1234' },
        { fetcher: failing }
      )],
      ['fetchWithdrawalPolicy', () => fetchWithdrawalPolicy({ fetcher: failing })],
      ['fetchWithdrawals', () => fetchWithdrawals({ page: 1, size: 20 }, { fetcher: failing })],
      ['requestWithdrawal', () => requestWithdrawal('120', { fetcher: failing })],
      ['cancelWithdrawal', () => cancelWithdrawal('501', { fetcher: failing })]
    ]

    for (const [name, call] of calls) {
      await expect(call()).rejects.toMatchObject({ code: `api.commerce.${name}` })
    }
  })

  it('treats a conflict or a just-raised minimum as a stale page, and nothing else', () => {
    const conflict = (messageKey: string, code = 409) =>
      new ApiError(code, '后端的说法', messageKey, apiProblem(code, messageKey, '后端的说法'))

    expect(isMerchantWithdrawalStale(conflict('commerce.withdrawal.pending_exists'))).toBe(true)
    expect(isMerchantWithdrawalStale(conflict('commerce.withdrawal.processing'))).toBe(true)
    expect(isMerchantWithdrawalStale(conflict('commerce.withdrawal.below_minimum', 400))).toBe(true)
    // 格式问题是表单的事，重拉也改变不了什么
    expect(isMerchantWithdrawalStale(conflict('commerce.withdrawal.amount_invalid', 400))).toBe(false)
    expect(isMerchantWithdrawalStale(conflict('commerce.withdrawal.not_found', 404))).toBe(false)
    expect(isMerchantWithdrawalStale(new Error('offline'))).toBe(false)
  })
})
