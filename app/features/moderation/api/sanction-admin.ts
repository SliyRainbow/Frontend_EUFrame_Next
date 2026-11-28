/**
 * 管理后台禁言处置。
 *
 * 后端契约（AdminUserSanctionController，/api/v1/admin/users/**，EDITOR 起步）：
 *   GET  /{id}/sanctions?limit -> ApiData<SanctionRecord[]>
 *   POST /{id}/mute            -> ApiData<SanctionRecord>   body: { days?, reason? }
 *   POST /{id}/unmute          -> ApiData<string>
 *
 * days 不传或 <= 0 表示永久禁言（需人工解除）。
 */
import { buildOptions, getDefaultFetcher, unwrap, type ApiRequestOptions } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'

/** 禁言时长的可选天数；null 表示永久（需人工解除）。举报处置与用户详情共用这一组 */
export const MUTE_DURATION_OPTIONS: ReadonlyArray<number | null> = [1, 3, 7, 30, null]

export interface AdminSanctionRecord {
  id: string
  userId: string
  type: 'MUTE'
  reason: string
  issuedBy: string
  /** 处置人的称呼；账号已不在时后端给「用户 + id」 */
  issuedByName: string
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
  options: ApiRequestOptions & { limit?: number } = {}
): Promise<AdminSanctionRecord[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const records = await unwrap(
    () => fetcher<ApiSanctionRecord[]>(
      `/api/v1/admin/users/${encodeURIComponent(normalizeId(userId, 'user id'))}/sanctions`,
      buildOptions({ apiBase: options.apiBase, query: { limit: options.limit }, signal: options.signal })
    ),
    'api.admin.fetchUserSanctions'
  )
  return (records ?? []).map(mapRecord)
}

export async function muteUser(
  userId: ApiId,
  payload: { days?: number | null, reason?: string },
  options: ApiRequestOptions = {}
): Promise<AdminSanctionRecord> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const record = await unwrap(
    () => fetcher<ApiSanctionRecord>(
      `/api/v1/admin/users/${encodeURIComponent(normalizeId(userId, 'user id'))}/mute`,
      buildOptions({
        apiBase: options.apiBase,
        signal: options.signal,
        method: 'POST',
        body: {
          // 永久禁言不传 days，后端据此判定
          ...(payload.days && payload.days > 0 ? { days: payload.days } : {}),
          ...(payload.reason ? { reason: payload.reason } : {})
        }
      })
    ),
    'api.admin.muteUser'
  )
  return mapRecord(record)
}

export async function unmuteUser(userId: ApiId, options: ApiRequestOptions = {}): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<string>(
      `/api/v1/admin/users/${encodeURIComponent(normalizeId(userId, 'user id'))}/unmute`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })
    ),
    'api.admin.unmuteUser'
  )
}
