/**
 * 管理后台禁言处置。
 *
 * 后端契约（AdminUserSanctionController，/api/admin/users/**，EDITOR 起步）：
 *   GET  /{id}/sanctions?limit -> Result<SanctionRecord[]>
 *   POST /{id}/mute            -> Result<SanctionRecord>   body: { days?, reason? }
 *   POST /{id}/unmute          -> Result<string>
 *
 * days 不传或 <= 0 表示永久禁言（需人工解除）。
 */
import { buildOptions, getDefaultFetcher, unwrap } from '../http'
import type { AdminServiceOptions } from './types'
import { normalizeId, type ApiId } from '../../utils/id'

export interface AdminSanctionRecord {
  id: string
  userId: string
  type: 'MUTE'
  reason: string
  issuedBy: string
  startsAt: string
  /** null 表示永久 */
  expiresAt: string | null
  revokedAt: string | null
  /** 当前是否仍生效（未撤销且未过期） */
  active: boolean
}

type ApiSanctionRecord = Omit<AdminSanctionRecord, 'id' | 'userId' | 'issuedBy'> & {
  id: ApiId
  userId: ApiId
  issuedBy: ApiId
}

function mapRecord(value: ApiSanctionRecord): AdminSanctionRecord {
  return {
    ...value,
    id: normalizeId(value.id, 'sanction id'),
    userId: normalizeId(value.userId, 'user id'),
    issuedBy: normalizeId(value.issuedBy, 'operator id')
  }
}

export async function fetchUserSanctions(
  userId: ApiId,
  options: AdminServiceOptions & { limit?: number } = {}
): Promise<AdminSanctionRecord[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const records = await unwrap(
    fetcher<ApiSanctionRecord[]>(
      `/api/admin/users/${encodeURIComponent(normalizeId(userId, 'user id'))}/sanctions`,
      buildOptions({ apiBase: options.apiBase, query: { limit: options.limit } })
    ),
    '处置记录加载失败'
  )
  return (records ?? []).map(mapRecord)
}

export async function muteUser(
  userId: ApiId,
  payload: { days?: number | null, reason?: string },
  options: AdminServiceOptions = {}
): Promise<AdminSanctionRecord> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const record = await unwrap(
    fetcher<ApiSanctionRecord>(
      `/api/admin/users/${encodeURIComponent(normalizeId(userId, 'user id'))}/mute`,
      buildOptions({
        apiBase: options.apiBase,
        method: 'POST',
        body: {
          // 永久禁言不传 days，后端据此判定
          ...(payload.days && payload.days > 0 ? { days: payload.days } : {}),
          ...(payload.reason ? { reason: payload.reason } : {})
        }
      })
    ),
    '禁言失败'
  )
  return mapRecord(record)
}

export async function unmuteUser(userId: ApiId, options: AdminServiceOptions = {}): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    fetcher<string>(
      `/api/admin/users/${encodeURIComponent(normalizeId(userId, 'user id'))}/unmute`,
      buildOptions({ apiBase: options.apiBase, method: 'POST' })
    ),
    '解除禁言失败'
  )
}
