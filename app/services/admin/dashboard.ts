/**
 * 管理后台仪表盘服务：拉总览统计。
 *
 * 后端契约：
 *   GET /api/admin/dashboard/stats -> Result<DashboardStats>
 *     { totalUsers, totalContents, pendingReviews }
 *
 * 鉴权：HttpOnly cookie + 后端 ADMIN/EDITOR 分级授权。
 * 失败一律抛 ApiError，由调用方 / 全局错误钩子兜底。
 */
import { buildOptions, getDefaultFetcher, unwrap } from '../http'
import type { AdminServiceOptions } from './types'

export interface AdminDashboardStats {
  totalUsers: number
  totalContents: number
  pendingReviews: number
  publishedContents: number
  rejectedContents: number
  draftContents: number
  archivedContents: number
}

export async function fetchAdminDashboardStats(
  options: AdminServiceOptions = {}
): Promise<AdminDashboardStats> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<AdminDashboardStats>(
      '/api/admin/dashboard/stats',
      buildOptions({ apiBase: options.apiBase, signal: options.signal })
    ),
    'api.admin.fetchAdminDashboardStats'
  )
}
