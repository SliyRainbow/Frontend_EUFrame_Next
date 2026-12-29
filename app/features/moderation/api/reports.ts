/**
 * 举报服务（跨域）。
 *
 * 后端契约（euframe-moderation ReportController）：
 *   POST /api/v1/moderation/reports  body: { targetType, targetId, reason, detail? }
 *
 * 作品、帖子、回复、评论、用户共用这一个端点——只换 targetType。
 * 幂等：同一举报人对同一目标的重复举报会被后端静默合并，不会报错。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'

/** 与后端 ReportTargetType 枚举一一对应。 */
export type ReportTargetType = 'ARTICLE' | 'TOPIC' | 'REPLY' | 'COMMENT' | 'USER'

/** 与后端 SubmitReportUseCase.REASONS 白名单一致。 */
export type ReportReason = 'SPAM' | 'ABUSE' | 'ILLEGAL' | 'PORN' | 'OTHER'

/** 与后端 ReportStatus 一致。 */
export type ReportStatus = 'OPEN' | 'RESOLVED' | 'DISMISSED'

export const REPORT_REASONS: ReportReason[] = ['SPAM', 'ABUSE', 'ILLEGAL', 'PORN', 'OTHER']
export const REPORT_STATUSES: readonly ReportStatus[] = ['OPEN', 'RESOLVED', 'DISMISSED']

export interface ReportServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

export interface MyReportItem {
  id: string
  targetType: string
  targetId: string
  targetExcerpt: string | null
  targetLink: string | null
  targetMissing: boolean
  reason: string
  detail: string | null
  status: string
  handleNote: string | null
  createdAt: string
  handledAt: string | null
}

export interface MyReportsPage {
  content: MyReportItem[]
  totalElements: number
  totalPages: number
  number: number
  size: number
  first: boolean
  last: boolean
  empty: boolean
  numberOfElements: number
}

interface ApiMyReportItem {
  id: ApiId
  targetType?: string | null
  targetId: ApiId
  targetExcerpt?: string | null
  targetLink?: string | null
  targetMissing?: boolean | null
  reason?: string | null
  detail?: string | null
  status?: string | null
  handleNote?: string | null
  createdAt?: string | null
  handledAt?: string | null
}

interface ApiMyReportsPage {
  content?: ApiMyReportItem[] | null
  totalElements?: number | null
  totalPages?: number | null
  number?: number | null
  size?: number | null
  first?: boolean | null
  last?: boolean | null
  empty?: boolean | null
  numberOfElements?: number | null
}

function mapMyReportItem(item: ApiMyReportItem): MyReportItem {
  return {
    id: normalizeId(item.id, 'report id'),
    targetType: item.targetType ?? '',
    targetId: normalizeId(item.targetId, 'target id'),
    targetExcerpt: item.targetExcerpt ?? null,
    targetLink: item.targetLink ?? null,
    targetMissing: Boolean(item.targetMissing),
    reason: item.reason ?? 'OTHER',
    detail: item.detail ?? null,
    status: item.status ?? 'OPEN',
    handleNote: item.handleNote ?? null,
    createdAt: item.createdAt ?? '',
    handledAt: item.handledAt ?? null
  }
}

export async function fetchMyReports(
  query: { status?: string, page?: number, size?: number } = {},
  options: ReportServiceOptions = {}
): Promise<MyReportsPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const status = query.status?.trim() || undefined
  const page = query.page ?? 1
  const size = query.size ?? 20
  const result = await unwrap(
    () => fetcher<ApiMyReportsPage>('/api/v1/moderation/reports/mine', buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: { status, page, size }
    })),
    'api.moderation.fetchMyReports'
  )
  const content = (result?.content ?? []).map(mapMyReportItem)
  const totalElements = Math.max(0, Number(result?.totalElements ?? content.length) || 0)
  const totalPages = Math.max(0, Number(result?.totalPages ?? 0) || 0)
  return {
    content,
    totalElements,
    totalPages,
    number: Math.max(0, Number(result?.number ?? (page - 1)) || 0),
    size: Math.max(1, Number(result?.size ?? size) || size),
    first: Boolean(result?.first ?? page <= 1),
    last: Boolean(result?.last ?? (totalPages === 0 || page >= totalPages)),
    empty: Boolean(result?.empty ?? content.length === 0),
    numberOfElements: Math.max(0, Number(result?.numberOfElements ?? content.length) || 0)
  }
}

export async function submitReport(
  target: { targetType: ReportTargetType, targetId: ApiId },
  payload: { reason: ReportReason, detail?: string },
  options: ReportServiceOptions = {}
): Promise<boolean> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<boolean>('/api/v1/moderation/reports', buildOptions({
      apiBase: options.apiBase,
      method: 'POST',
      signal: options.signal,
      body: {
        targetType: target.targetType,
        targetId: normalizeId(target.targetId, 'target id'),
        reason: payload.reason,
        detail: payload.detail?.trim() || undefined
      }
    })),
    'api.moderation.submitReport'
  )
}
