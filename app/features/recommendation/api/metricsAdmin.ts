import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import {
  isRecommendationReasonChannel,
  type DailyReasonMetrics,
  type HomeFeedMetrics,
  type ReasonMetrics
} from '../model/recommendation'

/**
 * 后台推荐效果（编辑及以上）：首页和分区个性化推荐各召回渠道的曝光与点击，按用户去重。
 *
 *   GET /api/v1/admin/recommendation/metrics?days=14
 *     -> { from, to, totals: [{ reason, impressions, clicks }], days: [{ date, reason, impressions, clicks }] }
 */
const PATH = '/api/v1/admin/recommendation/metrics'

/** 与服务端 HomeFeedMetricsQuery.MAX_DAYS 一致。 */
export const MAX_METRICS_DAYS = 90

interface ApiReasonMetrics {
  reason: string
  impressions: number
  clicks: number
}

interface ApiHomeFeedMetrics {
  from: string
  to: string
  totals: ApiReasonMetrics[]
  days: Array<ApiReasonMetrics & { date: string }>
}

export interface RecommendationMetricsRequestOptions {
  scope?: string
  apiBase?: string
  signal?: AbortSignal
  fetcher?: Fetcher
}

/** 认不出的理由不列：数据是服务端按它自己的枚举写的，前端落后时少一行，不该整页出错。 */
function mapMetrics(row: ApiReasonMetrics): ReasonMetrics | null {
  if (!isRecommendationReasonChannel(row.reason)) return null
  const impressions = Number(row.impressions) || 0
  const clicks = Number(row.clicks) || 0
  return { reason: row.reason, impressions, clicks, clickRate: impressions > 0 ? clicks / impressions : null }
}

export async function fetchRecommendationMetrics(
  days: number,
  options: RecommendationMetricsRequestOptions = {}
): Promise<HomeFeedMetrics> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const data = await unwrap(
    () => fetcher<ApiHomeFeedMetrics>(PATH, buildOptions({ apiBase: options.apiBase, signal: options.signal,
      query: { days, ...(options.scope ? { scope: options.scope } : {}) } })),
    'api.admin.fetchRecommendationMetrics'
  )
  return {
    from: data?.from ?? '',
    to: data?.to ?? '',
    totals: (data?.totals ?? []).flatMap(row => mapMetrics(row) ?? []),
    days: (data?.days ?? []).flatMap((row): DailyReasonMetrics[] => {
      const metrics = mapMetrics(row)
      return metrics ? [{ ...metrics, date: row.date }] : []
    })
  }
}
