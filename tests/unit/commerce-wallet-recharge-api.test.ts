/**
 * 钱包充值接口的传输契约。
 *
 * 钉住：create 的方法/路径/字符串金额原样上送（金额不过 number）、
 * sync 的路径、以及线上 amount 可能是 JSON number 时的归一化。
 */
import { createWalletRecharge, syncWalletRecharge } from '../../app/features/commerce/api/wallet-recharge'
import type { Fetcher } from '../../app/services/http'

function recordingFetcher<T>(data: T) {
  const calls: Array<{ url: string; options: unknown }> = []
  const fetcher = vi.fn(async (url: string, options: unknown) => {
    calls.push({ url, options })
    return { code: 200, data }
  }) as unknown as Fetcher
  return { calls, fetcher }
}

describe('commerce wallet-recharge api', () => {
  it('createWalletRecharge POSTs the string amount and returns the payUrl untouched', async () => {
    const { calls, fetcher } = recordingFetcher({
      payNo: 'P1001',
      payUrl: 'https://order.eqmemory.cn/submit.php?out_trade_no=P1001&sign=abc',
      amount: '0.10'
    })

    const created = await createWalletRecharge('0.10', { fetcher })

    expect(calls[0]).toEqual({
      url: '/api/commerce/payments/wallet-recharge',
      options: {
        retry: false,
        method: 'POST',
        body: { amount: '0.10' },
        headers: { 'X-EUFrame-CSRF': '1' },
        credentials: 'include'
      }
    })
    expect(created.payNo).toBe('P1001')
    // payUrl 是服务端签好名的外链：原样透传，前端不解析不修改
    expect(created.payUrl).toBe('https://order.eqmemory.cn/submit.php?out_trade_no=P1001&sign=abc')
    expect(created.amount).toBe('0.10')
  })

  it('normalizes a numeric amount on the wire to a decimal string', async () => {
    // 后端 BigDecimal 线上可能是 JSON number：归一成字符串，展示层不做 number 转换
    const { fetcher } = recordingFetcher({ payNo: 'P1001', payUrl: 'https://x', amount: 0.1 })

    const created = await createWalletRecharge('0.10', { fetcher })

    expect(created.amount).toBe('0.1')
    expect(typeof created.amount).toBe('string')
  })

  it('syncWalletRecharge POSTs to the sync path and maps the recharge view', async () => {
    const { calls, fetcher } = recordingFetcher({
      payNo: 'P1001',
      status: 'PAID',
      amount: '0.10',
      paidAt: '2026-09-21T08:05:00Z'
    })

    const result = await syncWalletRecharge('P1001', { fetcher })

    expect(calls[0]).toEqual({
      url: '/api/commerce/payments/wallet-recharge/P1001/sync',
      options: { retry: false, method: 'POST', headers: { 'X-EUFrame-CSRF': '1' }, credentials: 'include' }
    })
    expect(result).toMatchObject({ payNo: 'P1001', status: 'PAID', amount: '0.10' })
  })

  it('propagates business errors (e.g. payment not configured)', async () => {
    const fetcher = vi.fn(async () => ({
      code: 503,
      message: '支付通道未配置',
      messageKey: 'commerce.payment.not_configured',
      data: null
    })) as unknown as Fetcher

    await expect(createWalletRecharge('0.10', { fetcher })).rejects.toMatchObject({
      code: 503,
      messageKey: 'commerce.payment.not_configured'
    })
  })
})
