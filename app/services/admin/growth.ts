/**
 * 管理后台成长体系服务（等级 / 任务 / 签到 / 用户调整）。
 *
 * 后端契约（euframe-admin AdminGrowthController，全部以 /api/admin/growth 为前缀）：
 *   GET    /levels                 -> Result<LevelRule[]>
 *   POST   /levels                 -> Result<void>   body: LevelRule（id 缺省即新增）
 *   DELETE /levels/{id}            -> Result<void>
 *   GET    /tasks                  -> Result<TaskRule[]>
 *   POST   /tasks                  -> Result<void>   body: TaskRule
 *   DELETE /tasks/{id}             -> Result<void>
 *   GET    /signin                 -> Result<SignInConfig[]>
 *   POST   /signin                 -> Result<void>   body: SignInConfig[]（整集替换）
 *   POST   /users/{userId}/adjust  -> Result<void>   body: { amount, type, reason }
 *
 * 字段口径直接对齐后端 entity，避免再起一层 mapper。
 */
import { buildOptions, getDefaultFetcher, unwrap } from '../http'
import type { AdminServiceOptions } from './types'
import { normalizeId, type ApiId } from '../../utils/id'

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

export async function fetchAdminLevels(options: AdminServiceOptions = {}): Promise<AdminLevelRule[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<AdminLevelRule[]>(
      '/api/admin/growth/levels',
      buildOptions({ apiBase: options.apiBase, signal: options.signal })
    ),
    'api.admin.fetchAdminLevels'
  )
}

export async function saveAdminLevel(
  rule: AdminLevelRule,
  options: AdminServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<void>(
      '/api/admin/growth/levels',
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: rule })
    ),
    'api.admin.saveAdminLevel'
  )
}

export async function deleteAdminLevel(
  id: number,
  options: AdminServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<void>(
      `/api/admin/growth/levels/${id}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'DELETE' })
    ),
    'api.admin.deleteAdminLevel'
  )
}

// ============ 任务规则 ============

export async function fetchAdminTasks(options: AdminServiceOptions = {}): Promise<AdminTaskRule[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<AdminTaskRule[]>(
      '/api/admin/growth/tasks',
      buildOptions({ apiBase: options.apiBase, signal: options.signal })
    ),
    'api.admin.fetchAdminTasks'
  )
}

export async function saveAdminTask(
  rule: AdminTaskRule,
  options: AdminServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<void>(
      '/api/admin/growth/tasks',
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: rule })
    ),
    'api.admin.saveAdminTask'
  )
}

export async function deleteAdminTask(
  id: number,
  options: AdminServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<void>(
      `/api/admin/growth/tasks/${id}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'DELETE' })
    ),
    'api.admin.deleteAdminTask'
  )
}

// ============ 签到配置 ============

export async function fetchAdminSignInConfigs(
  options: AdminServiceOptions = {}
): Promise<AdminSignInConfig[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<AdminSignInConfig[]>(
      '/api/admin/growth/signin',
      buildOptions({ apiBase: options.apiBase, signal: options.signal })
    ),
    'api.admin.fetchAdminSignInConfigs'
  )
}

/** 后端是整集替换（POST list），调用方需要把改动后的全量数组传过去。 */
export async function saveAdminSignInConfigs(
  configs: AdminSignInConfig[],
  options: AdminServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<void>(
      '/api/admin/growth/signin',
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: configs })
    ),
    'api.admin.saveAdminSignInConfigs'
  )
}

// ============ 用户成长干预 ============

export async function adjustAdminUserGrowth(
  userId: ApiId,
  payload: AdminGrowthAdjustPayload,
  options: AdminServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<void>(
      `/api/admin/growth/users/${encodeURIComponent(normalizeId(userId, 'user id'))}/adjust`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: payload, signal: options.signal })
    ),
    'api.admin.adjustAdminUserGrowth'
  )
}
