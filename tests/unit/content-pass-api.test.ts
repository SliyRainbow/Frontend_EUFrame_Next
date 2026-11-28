import { apiProblem } from '../fixtures/api-problem'
/**
 * 内容通行证的传输契约。
 *
 * 钉住：路径与方法；购买带 Idempotency-Key 头，请求体只有套餐、付法、确认价与两项同意（不带 userId）；
 * 金额归一成字符串、id 字符串化；后台的 maxRating 映射成 rating；哪些 409 说明页面过时了要重拿。
 */
import {
  fetchPassOverview,
  isStalePassOfferError,
  purchasePass
} from '../../app/features/content-pass/api/content-pass'
import {
  createPassPlan,
  deletePassPlan,
  fetchPassPlans,
  updatePassPlan
} from '../../app/features/content-pass/api/content-pass-admin'
import { ApiError, type Fetcher } from '../../app/services/http'

interface RecordedOptions {
  method?: string
  body?: unknown
  headers?: Record<string, string>
}

function recordingFetcher<T>(data: T) {
  const calls: Array<{ url: string; options: RecordedOptions }> = []
  const fetcher = vi.fn(async (url: string, options: RecordedOptions) => {
    calls.push({ url, options })
    return data === undefined ? undefined : { data }
  }) as unknown as Fetcher
  return { calls, fetcher }
}

function conflict(messageKey: string) {
  return new ApiError(409, messageKey, messageKey, apiProblem(409, messageKey, messageKey))
}

describe('content pass api', () => {
  it('reads my pass and what each plan would do', async () => {
    const read = recordingFetcher({
      pass: { rating: 'TEEN', method: 'ADMIN_GRANT', grantedAt: '2026-09-01T00:00:00Z', expiresAt: '2027-09-01T00:00:00Z', active: true },
      plans: [{
        id: 3, name: '成人月卡', description: null, rating: 'ADULT', durationDays: 30, pricePoints: 500, priceAmount: 6,
        ageAttestationRequired: true, change: 'UPGRADE', resultingExpiresAt: '2026-11-04T08:00:00Z', shortensCurrent: true,
        unavailableReason: null
      }]
    })

    const overview = await fetchPassOverview({ fetcher: read.fetcher })

    expect(read.calls[0]?.url).toBe('/api/v1/me/pass')
    expect(overview.pass?.rating).toBe('TEEN')
    expect(overview.plans[0]).toMatchObject({ id: '3', priceAmount: '6', change: 'UPGRADE', shortensCurrent: true })
  })

  it('buys with the key in the header and the consents in the body', async () => {
    const buy = recordingFetcher({
      purchaseNo: 'P20261005080000abcd1234', planId: 3, rating: 'ADULT', change: 'UPGRADE', paymentMethod: 'BALANCE',
      paidPoints: null, paidAmount: 6, expiresAt: '2026-11-04T08:00:00Z'
    })

    const receipt = await purchasePass({
      planId: '3', paymentMethod: 'BALANCE', confirmedPrice: '6.00', acceptShorterPass: true, ageAttested: true,
      idempotencyKey: 'click-1'
    }, { fetcher: buy.fetcher })

    expect(buy.calls[0]).toMatchObject({
      url: '/api/v1/me/pass/purchases',
      options: {
        method: 'POST',
        body: { planId: '3', paymentMethod: 'BALANCE', confirmedPrice: '6.00', acceptShorterPass: true, ageAttested: true },
        headers: { 'Idempotency-Key': 'click-1' }
      }
    })
    expect(receipt).toMatchObject({ planId: '3', paidAmount: '6', change: 'UPGRADE' })
  })

  it('treats a changed price or a changed pass as a stale page, and nothing else', () => {
    for (const key of ['content_pass.price_changed', 'content_pass.shorter_pass_unconfirmed', 'content_pass.already_permanent',
      'content_pass.higher_rating_held', 'content_pass.permanent_lower_held', 'content_pass.renewal_limit']) {
      expect(isStalePassOfferError(conflict(key))).toBe(true)
    }
    expect(isStalePassOfferError(conflict('content_pass.idempotency_conflict'))).toBe(false)
    expect(isStalePassOfferError(new ApiError(403, 'x', 'content_pass.under_age', apiProblem(403, 'content_pass.under_age', 'x'))))
      .toBe(false)
  })

  it('manages plans with the rating called maxRating on the wire', async () => {
    const view = {
      id: 9, name: '成人年卡', description: null, maxRating: 'ADULT', durationDays: 365, pricePoints: null, priceAmount: 60,
      listed: true, sortOrder: 0, purchaseCount: 2
    }
    const list = recordingFetcher([view])
    expect(await fetchPassPlans({ fetcher: list.fetcher })).toEqual([{
      id: '9', name: '成人年卡', description: null, rating: 'ADULT', durationDays: 365, pricePoints: null, priceAmount: '60',
      listed: true, sortOrder: 0, purchaseCount: 2
    }])
    expect(list.calls[0]?.url).toBe('/api/v1/admin/passes/plans')

    const draft = {
      name: '成人年卡', description: null, rating: 'ADULT' as const, durationDays: 365, pricePoints: null, priceAmount: '60.00',
      listed: true, sortOrder: 0
    }
    const wire = { name: '成人年卡', description: null, maxRating: 'ADULT', durationDays: 365, pricePoints: null,
      priceAmount: '60.00', listed: true, sortOrder: 0 }
    const create = recordingFetcher(view)
    await createPassPlan(draft, { fetcher: create.fetcher })
    expect(create.calls[0]).toMatchObject({ url: '/api/v1/admin/passes/plans', options: { method: 'POST', body: wire } })

    const update = recordingFetcher(view)
    await updatePassPlan('9', draft, { fetcher: update.fetcher })
    expect(update.calls[0]).toMatchObject({ url: '/api/v1/admin/passes/plans/9', options: { method: 'PUT', body: wire } })

    const remove = recordingFetcher(undefined)
    await deletePassPlan('9', { fetcher: remove.fetcher })
    expect(remove.calls[0]).toMatchObject({ url: '/api/v1/admin/passes/plans/9', options: { method: 'DELETE' } })
  })
})
