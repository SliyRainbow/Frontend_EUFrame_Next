/**
 * 用户侧处罚记录查询与申诉服务。
 *
 * 后端契约（euframe-moderation SanctionController）：
 *   GET  /api/v1/moderation/sanctions/mine?limit=50
 *   POST /api/v1/moderation/sanctions/{sanctionId}/appeal  body: { reason }
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'

export type SanctionType = 'MUTE' | string
export type AppealStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | string

export interface SanctionServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

export interface AppealSummary {
  id: string
  status: AppealStatus
  reason: string
  reviewNote: string | null
  createdAt: string
  reviewedAt: string | null
}

export interface MySanctionItem {
  id: string
  type: SanctionType
  reason: string
  startsAt: string
  expiresAt: string | null
  revokedAt: string | null
  active: boolean
  latestAppealStatus: AppealStatus | null
  latestAppeal: AppealSummary | null
}

export interface MyAppealItem {
  id: string
  sanctionId: string
  reason: string
  status: AppealStatus
  reviewNote: string | null
  reviewedAt: string | null
  createdAt: string
}

interface ApiAppealSummary {
  id: ApiId
  status?: string | null
  reason?: string | null
  reviewNote?: string | null
  createdAt?: string | null
  reviewedAt?: string | null
}

interface ApiMySanctionItem {
  id: ApiId
  type?: string | null
  reason?: string | null
  startsAt?: string | null
  expiresAt?: string | null
  revokedAt?: string | null
  active?: boolean | null
  latestAppealStatus?: string | null
  latestAppeal?: ApiAppealSummary | null
}

interface ApiMyAppealItem {
  id: ApiId
  sanctionId: ApiId
  reason?: string | null
  status?: string | null
  reviewNote?: string | null
  reviewedAt?: string | null
  createdAt?: string | null
}

function mapAppealSummary(item: ApiAppealSummary): AppealSummary {
  return {
    id: normalizeId(item.id, 'appeal id'),
    status: item.status ?? 'PENDING',
    reason: item.reason ?? '',
    reviewNote: item.reviewNote ?? null,
    createdAt: item.createdAt ?? '',
    reviewedAt: item.reviewedAt ?? null
  }
}

function mapMySanctionItem(item: ApiMySanctionItem): MySanctionItem {
  const latestAppeal = item.latestAppeal ? mapAppealSummary(item.latestAppeal) : null
  return {
    id: normalizeId(item.id, 'sanction id'),
    type: item.type ?? 'MUTE',
    reason: item.reason ?? '',
    startsAt: item.startsAt ?? '',
    expiresAt: item.expiresAt ?? null,
    revokedAt: item.revokedAt ?? null,
    active: Boolean(item.active),
    latestAppealStatus: item.latestAppealStatus ?? latestAppeal?.status ?? null,
    latestAppeal
  }
}

function mapMyAppealItem(item: ApiMyAppealItem): MyAppealItem {
  return {
    id: normalizeId(item.id, 'appeal id'),
    sanctionId: normalizeId(item.sanctionId, 'sanction id'),
    reason: item.reason ?? '',
    status: item.status ?? 'PENDING',
    reviewNote: item.reviewNote ?? null,
    reviewedAt: item.reviewedAt ?? null,
    createdAt: item.createdAt ?? ''
  }
}

export async function fetchMySanctions(
  query: { limit?: number } = {},
  options: SanctionServiceOptions = {}
): Promise<MySanctionItem[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const limit = query.limit ?? 50
  const result = await unwrap(
    () => fetcher<ApiMySanctionItem[]>('/api/v1/moderation/sanctions/mine', buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: { limit }
    })),
    'api.moderation.fetchMySanctions'
  )
  return (result ?? []).map(mapMySanctionItem)
}

export async function submitSanctionAppeal(
  sanctionId: ApiId,
  payload: { reason: string },
  options: SanctionServiceOptions = {}
): Promise<MyAppealItem> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const id = normalizeId(sanctionId, 'sanction id')
  const result = await unwrap(
    () => fetcher<ApiMyAppealItem>(
      `/api/v1/moderation/sanctions/${encodeURIComponent(id)}/appeal`,
      buildOptions({
        apiBase: options.apiBase,
        method: 'POST',
        signal: options.signal,
        body: { reason: payload.reason.trim() }
      })
    ),
    'api.moderation.submitSanctionAppeal'
  )
  return mapMyAppealItem(result)
}
