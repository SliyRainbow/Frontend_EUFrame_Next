/**
 * 管理后台举报中心服务。
 *
 * 后端契约（euframe-admin AdminReportController，/api/v1/admin/reports/**，EDITOR 起步）：
 *   GET  /?status&targetType&page&size -> ApiData<PageApiData<Item>>
 *   GET  /summary                      -> ApiData<{ openTotal, openByTargetType }>
 *   POST /{id}/handle                  -> ApiData<string>   body: { action: resolve|dismiss, note? }
 */
import { buildOptions, getDefaultFetcher, unwrap, type SpringPage, type ApiRequestOptions } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import type { ReportReason, ReportTargetType } from './reports'

export type AdminReportStatus = 'OPEN' | 'RESOLVED' | 'DISMISSED'

export interface AdminReportItem {
  id: string
  targetType: ReportTargetType
  targetId: string
  /** 目标摘要；目标已被删除/注销时为空串 */
  targetExcerpt: string
  /** 站内跳转路径；无处可跳时为空串 */
  targetLink: string
  /** 目标已不存在——列表上给出"内容已消失"提示 */
  targetMissing: boolean
  /** 被举报内容的作者；目标已删除时为 null。处置时据此一键禁言 */
  targetAuthorId: string | null
  targetAuthorName: string | null
  /** 该作者当前是否已在禁言中，避免重复处置 */
  targetAuthorMuted: boolean
  reporterId: string
  reporterName: string
  reason: ReportReason
  detail: string
  status: AdminReportStatus
  handledBy: string | null
  handledByName: string | null
  handledNote: string
  handledAt: string | null
  createdAt: string
}

export interface AdminReportSummary {
  openTotal: number
  /** 目标类型 → 待处置数；没有待处置的类型不出现 */
  openByTargetType: Partial<Record<ReportTargetType, number>>
}

type ApiReportItem = Omit<AdminReportItem, 'id' | 'targetId' | 'reporterId' | 'handledBy' | 'targetAuthorId'> & {
  id: ApiId
  targetId: ApiId
  reporterId: ApiId
  handledBy: ApiId | null
  targetAuthorId: ApiId | null
}

function mapItem(value: ApiReportItem): AdminReportItem {
  return {
    ...value,
    id: normalizeId(value.id, 'report id'),
    targetId: normalizeId(value.targetId, 'target id'),
    reporterId: normalizeId(value.reporterId, 'reporter id'),
    handledBy: value.handledBy == null ? null : normalizeId(value.handledBy, 'handler id'),
    targetAuthorId: value.targetAuthorId == null ? null : normalizeId(value.targetAuthorId, 'target author id')
  }
}

export async function fetchAdminReports(
  request: { status?: AdminReportStatus, targetType?: ReportTargetType, page?: number, size?: number } = {},
  options: ApiRequestOptions = {}
): Promise<SpringPage<AdminReportItem>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<SpringPage<ApiReportItem>>('/api/v1/admin/reports', buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: {
        status: request.status,
        targetType: request.targetType,
        page: request.page,
        size: request.size
      }
    })),
    'api.admin.fetchAdminReports'
  )
  return { ...page, content: page.content.map(mapItem) }
}

export async function fetchAdminReportSummary(
  options: ApiRequestOptions = {}
): Promise<AdminReportSummary> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<AdminReportSummary>('/api/v1/admin/reports/summary', buildOptions({ apiBase: options.apiBase })),
    'api.admin.fetchAdminReportSummary'
  )
}

export async function handleAdminReport(
  id: ApiId,
  payload: { action: 'resolve' | 'dismiss', note?: string },
  options: ApiRequestOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<string>(
      `/api/v1/admin/reports/${encodeURIComponent(normalizeId(id, 'report id'))}/handle`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: payload, signal: options.signal })
    ),
    'api.admin.handleAdminReport'
  )
}
