/**
 * 后台店铺处置接口的传输契约。
 *
 * 钉住：列表与分级、处置记录、资金的路径；四个处置动作的路径与请求体（暂停、关店必带原因，
 * 恢复的原因可空——空的就不带请求体，调整分级的原因空的就不带）；线上 number 形态的 id 与
 * BigDecimal 抽成比例、资金金额被归一成字符串，账上缺了金额直接报错。
 */
import {
  changeMerchantTier,
  closeMerchant,
  fetchAdminMerchant,
  fetchAdminMerchants,
  fetchMerchantEvents,
  fetchMerchantFunds,
  fetchMerchantTiers,
  reactivateMerchant,
  suspendMerchant
} from '../../app/features/commerce/api/merchant-admin'
import type { Fetcher } from '../../app/services/http'

function merchantWire(overrides: Record<string, unknown> = {}) {
  return {
    id: 11,
    ownerUserId: 7,
    ownerName: '夜流',
    displayName: '夜流的小铺',
    summary: '手作立牌',
    avatarUrl: null,
    status: 'ACTIVE',
    tierCode: 'STANDARD',
    tierName: '标准',
    commissionRate: 0.05,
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

describe('admin merchant api', () => {
  it('lists shops by status and normalizes ids and the commission rate', async () => {
    const { calls, fetcher } = recordingFetcher(page([merchantWire()]))

    const result = await fetchAdminMerchants({ status: 'SUSPENDED', page: 1, size: 20 }, { fetcher })

    expect(calls[0]!.url).toBe('/api/v1/admin/commerce/merchants')
    expect(calls[0]!.options.query).toEqual({ status: 'SUSPENDED', page: 1, size: 20 })
    expect(result.content[0]).toMatchObject({ id: '11', ownerUserId: '7', commissionRate: '0.05' })
  })

  it('leaves the status out to list every shop', async () => {
    const { calls, fetcher } = recordingFetcher(page([]))

    await fetchAdminMerchants({ page: 1, size: 20 }, { fetcher })

    expect(calls[0]!.options.query).toEqual({ page: 1, size: 20 })
  })

  it('loads the tiers, one shop and its history', async () => {
    const tiers = recordingFetcher([{ code: 'STANDARD', displayName: '标准', commissionRate: '0.0500', description: null }])
    const shop = recordingFetcher(merchantWire({ commissionRate: null }))
    const history = recordingFetcher([{
      id: 31, action: 'SUSPEND', fromValue: 'ACTIVE', toValue: 'SUSPENDED', actorUserId: 1, actorName: '管理员',
      reason: '售假', createdAt: '2026-09-30T08:00:00Z'
    }])

    const tierList = await fetchMerchantTiers({ fetcher: tiers.fetcher })
    const merchant = await fetchAdminMerchant('11', { fetcher: shop.fetcher })
    const events = await fetchMerchantEvents('11', { fetcher: history.fetcher })

    expect(tiers.calls[0]!.url).toBe('/api/v1/admin/commerce/merchants/tiers')
    expect(tierList[0]!.commissionRate).toBe('0.0500')
    expect(shop.calls[0]!.url).toBe('/api/v1/admin/commerce/merchants/11')
    expect(merchant.commissionRate).toBeNull()
    expect(history.calls[0]!.url).toBe('/api/v1/admin/commerce/merchants/11/events')
    expect(events[0]).toMatchObject({ id: '31', actorUserId: '1', action: 'SUSPEND' })
  })

  it('loads a shop’s funds and turns the ledger amounts into strings', async () => {
    const { calls, fetcher } = recordingFetcher({
      settledNetAmount: 475, settledCommissionAmount: 25, settledPoints: 800, settledOrders: 3, pendingAmount: 79.8,
      pendingPoints: 120, withdrawingAmount: 200, withdrawnAmount: 0, availableAmount: 275
    })

    const funds = await fetchMerchantFunds('11', { fetcher, apiBase: '/backend' })

    expect(calls[0]).toEqual({
      url: '/api/v1/admin/commerce/merchants/11/funds',
      options: { retry: false, baseURL: '/backend', credentials: 'include' }
    })
    expect(funds).toEqual({
      settledNetAmount: '475', settledCommissionAmount: '25', settledPoints: 800, settledOrders: 3, pendingAmount: '79.8',
      pendingPoints: 120, withdrawingAmount: '200', withdrawnAmount: '0', availableAmount: '275'
    })
  })

  it('refuses a funds ledger with a missing figure instead of showing it as zero', async () => {
    const { fetcher } = recordingFetcher({
      settledNetAmount: 475, settledCommissionAmount: 25, settledPoints: 0, settledOrders: 3, pendingAmount: 0,
      pendingPoints: 0, withdrawingAmount: 0, withdrawnAmount: 200, availableAmount: null
    })

    await expect(fetchMerchantFunds('11', { fetcher })).rejects.toThrow('available amount')
  })

  it('suspends and closes with the reason in the body', async () => {
    const { calls, fetcher } = recordingFetcher(merchantWire({ status: 'SUSPENDED' }))

    const suspended = await suspendMerchant('11', '售假', { fetcher })
    await closeMerchant('11', '多次售假，关店', { fetcher })

    expect(suspended.status).toBe('SUSPENDED')
    expect(calls[0]).toEqual({
      url: '/api/v1/admin/commerce/merchants/11/suspend',
      options: { retry: false, method: 'POST', body: { reason: '售假' }, headers: { 'X-EUFrame-CSRF': '1' }, credentials: 'include' }
    })
    expect(calls[1]!.url).toBe('/api/v1/admin/commerce/merchants/11/close')
    expect(calls[1]!.options.body).toEqual({ reason: '多次售假，关店' })
  })

  it('reactivates with an optional reason: none means no body at all', async () => {
    const { calls, fetcher } = recordingFetcher(merchantWire())

    await reactivateMerchant('11', '  申诉通过  ', { fetcher })
    await reactivateMerchant('11', '', { fetcher })
    await reactivateMerchant('11', null, { fetcher })

    expect(calls[0]!.url).toBe('/api/v1/admin/commerce/merchants/11/reactivate')
    expect(calls[0]!.options.body).toEqual({ reason: '申诉通过' })
    expect(calls[1]!.options).not.toHaveProperty('body')
    expect(calls[2]!.options).not.toHaveProperty('body')
  })

  it('changes the tier, carrying the reason only when there is one', async () => {
    const { calls, fetcher } = recordingFetcher(merchantWire({ tierCode: 'PREMIUM', tierName: '优选', commissionRate: 0.08 }))

    const updated = await changeMerchantTier('11', { tierCode: 'PREMIUM', reason: '  年度续约  ' }, { fetcher })
    await changeMerchantTier('11', { tierCode: 'PREMIUM', reason: '   ' }, { fetcher })

    expect(calls[0]!.url).toBe('/api/v1/admin/commerce/merchants/11/tier')
    expect(calls[0]!.options.body).toEqual({ tierCode: 'PREMIUM', reason: '年度续约' })
    expect(calls[1]!.options.body).toEqual({ tierCode: 'PREMIUM' })
    expect(updated).toMatchObject({ tierCode: 'PREMIUM', commissionRate: '0.08' })
  })
})
