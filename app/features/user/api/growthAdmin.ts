/**
 * 成长规则、签到配置及人工调整的管理 API。
 *
 * 配置保存提交完整集合；同一次人工调整重试复用幂等键。传输模型与后端公开契约保持一致。
 */
import { requestNoContent, buildOptions, getDefaultFetcher, unwrap, type ApiRequestOptions } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'

export interface AdminLevelRule {
  id?: number
  level: number
  minExp: number
  name?: string | null
  icon?: string | null
  privileges?: string | null
}

export interface AdminTaskRule {
  id?: number
  taskCode: string
  name?: string | null
  description?: string | null
  expReward: number
  pointsReward: number
  dailyLimit: number
  /** DAILY / ONCE */
  type: string
  isActive: boolean
}

export interface AdminSignInConfig {
  id?: number
  dayNumber: number
  rewardPoints?: number | null
  rewardExp?: number | null
  extraReward?: string | null
  isCycleEnd?: boolean | null
}

export type AdminGrowthAdjustType = 'POINTS' | 'EXPERIENCE'

export interface AdminGrowthAdjustPayload {
  /** -1_000_000_000 ~ 1_000_000_000 */
  amount: number
  type: AdminGrowthAdjustType
  reason: string
  /** Retries of the same business operation must reuse this UUID. */
  idempotencyKey: string
}

// ============ 等级规则 ============

export async function fetchAdminLevels(options: ApiRequestOptions = {}): Promise<AdminLevelRule[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<AdminLevelRule[]>(
      '/api/v1/admin/growth/levels',
      buildOptions({ apiBase: options.apiBase, signal: options.signal })
    ),
    'api.admin.fetchAdminLevels'
  )
}

export async function saveAdminLevel(
  rule: AdminLevelRule,
  options: ApiRequestOptions = {}
): Promise<void> {
  await requestNoContent('/api/v1/admin/growth/levels', { ...options, method: 'POST', body: rule }, 'api.admin.saveAdminLevel')
}

export async function deleteAdminLevel(
  id: ApiId,
  options: ApiRequestOptions = {}
): Promise<void> {
  const safeId = encodeURIComponent(normalizeId(id, 'level rule id'))
  await requestNoContent(`/api/v1/admin/growth/levels/${safeId}`, { ...options, method: 'DELETE' }, 'api.admin.deleteAdminLevel')
}

// ============ 任务规则 ============

export async function fetchAdminTasks(options: ApiRequestOptions = {}): Promise<AdminTaskRule[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<AdminTaskRule[]>(
      '/api/v1/admin/growth/tasks',
      buildOptions({ apiBase: options.apiBase, signal: options.signal })
    ),
    'api.admin.fetchAdminTasks'
  )
}

export async function saveAdminTask(
  rule: AdminTaskRule,
  options: ApiRequestOptions = {}
): Promise<void> {
  await requestNoContent('/api/v1/admin/growth/tasks', { ...options, method: 'POST', body: rule }, 'api.admin.saveAdminTask')
}

export async function deleteAdminTask(
  id: ApiId,
  options: ApiRequestOptions = {}
): Promise<void> {
  const safeId = encodeURIComponent(normalizeId(id, 'task rule id'))
  await requestNoContent(`/api/v1/admin/growth/tasks/${safeId}`, { ...options, method: 'DELETE' }, 'api.admin.deleteAdminTask')
}

// ============ 签到配置 ============

export async function fetchAdminSignInConfigs(
  options: ApiRequestOptions = {}
): Promise<AdminSignInConfig[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<AdminSignInConfig[]>(
      '/api/v1/admin/growth/signin',
      buildOptions({ apiBase: options.apiBase, signal: options.signal })
    ),
    'api.admin.fetchAdminSignInConfigs'
  )
}

/** 后端是整集替换（POST list），调用方需要把改动后的全量数组传过去。 */
export async function saveAdminSignInConfigs(
  configs: AdminSignInConfig[],
  options: ApiRequestOptions = {}
): Promise<void> {
  await requestNoContent(
    '/api/v1/admin/growth/signin',
    { ...options, method: 'POST', body: configs },
    'api.admin.saveAdminSignInConfigs'
  )
}

// ============ 用户成长干预 ============

export async function adjustAdminUserGrowth(
  userId: ApiId,
  payload: AdminGrowthAdjustPayload,
  options: ApiRequestOptions = {}
): Promise<void> {
  await requestNoContent(
    `/api/v1/admin/growth/users/${encodeURIComponent(normalizeId(userId, 'user id'))}/adjust`,
    { ...options, method: 'POST', body: payload },
    'api.admin.adjustAdminUserGrowth'
  )
}
