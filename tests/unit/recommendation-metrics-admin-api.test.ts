/**
 * 后台「推荐效果」的传输契约：按天数取；点击率在前端算，没有曝光时是 null 而不是 NaN；认不出的理由不列。
 */
import { fetchRecommendationMetrics } from '../../app/features/recommendation/api/recommendation-metrics-admin'
import type { FetchOptions, Fetcher } from '../../app/services/http'

describe('recommendation metrics admin api', () => {
  it('reads the report for the requested days and works out the click-through rates', async () => {
    const calls: Array<{ url: string, options: FetchOptions }> = []
    const fetcher = vi.fn(async (url: string, options: FetchOptions = {}) => {
      calls.push({ url, options })
      return {
        code: 200,
        data: {
          from: '2026-09-20',
          to: '2026-09-26',
          totals: [
            { reason: 'SIMILAR', impressions: 200, clicks: 18 },
            { reason: 'FRESH', impressions: 0, clicks: 0 },
            { reason: 'RETIRED', impressions: 5, clicks: 1 }
          ],
          days: [{ date: '2026-09-26', reason: 'TITLE', impressions: 40, clicks: 10 }]
        }
      }
    }) as unknown as Fetcher

    const metrics = await fetchRecommendationMetrics(7, { apiBase: 'https://api.example', fetcher })

    expect(calls[0]).toMatchObject({
      url: '/api/admin/recommendation/metrics',
      options: { baseURL: 'https://api.example', query: { days: 7 } }
    })
    expect(metrics.from).toBe('2026-09-20')
    expect(metrics.totals).toEqual([
      { reason: 'SIMILAR', impressions: 200, clicks: 18, clickRate: 0.09 },
      { reason: 'FRESH', impressions: 0, clicks: 0, clickRate: null }
    ])
    expect(metrics.days).toEqual([{ date: '2026-09-26', reason: 'TITLE', impressions: 40, clicks: 10, clickRate: 0.25 }])
  })
})
