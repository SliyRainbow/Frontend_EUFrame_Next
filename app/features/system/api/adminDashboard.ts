/**
 * 管理后台仪表盘与全局待办角标聚合传输层。
 *
 * 后端契约：
 *   GET /api/v1/admin/dashboard/stats  -> ApiData<DashboardStats>
 *   GET /api/v1/admin/dashboard/badges -> ApiData<DashboardBadges>
 */
import { buildOptions, getDefaultFetcher, unwrap, type ApiRequestOptions } from '../../../services/http'

export interface AdminDashboardStats {
  totalUsers: number
  totalContents: number
  pendingReviews: number
  publishedContents: number
  rejectedContents: number
  draftContents: number
  archivedContents: number
}

export interface AdminDashboardBadges {
  content: number
  forumTopics: number
  comments: number
  openReports: number
  moderatorApplications: number
  merchantApplications: number
  products: number
  afterSales: number
  refunds: number
  withdrawals: number
}

export async function fetchAdminDashboardStats(
  options: ApiRequestOptions = {}
): Promise<AdminDashboardStats> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<AdminDashboardStats>(
      '/api/v1/admin/dashboard/stats',
      buildOptions({ apiBase: options.apiBase, signal: options.signal })
    ),
    'api.admin.fetchAdminDashboardStats'
  )
}

export async function fetchAdminDashboardBadges(
  options: ApiRequestOptions = {}
): Promise<AdminDashboardBadges> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<AdminDashboardBadges>(
      '/api/v1/admin/dashboard/badges',
      buildOptions({ apiBase: options.apiBase, signal: options.signal })
    ),
    'api.admin.fetchAdminDashboardBadges'
  )
}
