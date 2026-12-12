/**
 * 用户资料与账户调整的管理 API。
 *
 * 查询响应排除密码，标识符和金额保留安全的传输形式；分页元数据由调用方转换为界面页码。
 */
import { buildOptions, getDefaultFetcher, unwrap, type SpringPage, type ApiRequestOptions } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'

/**
 * 账号状态码（identity.user_account.status，后端 AccountStatus）。
 * SYSTEM 是系统占位账号（承接老站游客评论的「历史访客」）：不对应真人，后台对它只读。
 */
export const ACCOUNT_STATUS = { BANNED: 0, ACTIVE: 1, SYSTEM: 2 } as const

export interface AdminUserView {
  id: string
  username: string | null
  email: string | null
  phone: string | null
  nickname: string | null
  avatar: string | null
  /** 见后端 User.role：USER / EDITOR / MERCHANT / VIP / ADMIN */
  role: string
  /** 与后端 AccountStatus 同口径：见 ACCOUNT_STATUS */
  status: number
  /** BigDecimal → 字符串，前端展示前用 Intl 自己格式化 */
  balance: string
  points: number
  level: number
  experience: number
  createdAt: string
  updatedAt: string
}

export interface AdminUserListQuery {
  keyword?: string
  /** 1-indexed */
  page?: number
  size?: number
}

type AdminUserApiView = Omit<AdminUserView, 'id'> & { id: ApiId }

function mapAdminUserView(value: AdminUserApiView): AdminUserView {
  return { ...value, id: normalizeId(value.id, 'user id') }
}

function mapAdminUserPage(page: SpringPage<AdminUserApiView>): SpringPage<AdminUserView> {
  return { ...page, content: (page.content ?? []).map(mapAdminUserView) }
}

export interface AdminUserUpdatePayload {
  username?: string
  password?: string
  role?: 'USER' | 'ADMIN' | 'EDITOR' | 'MERCHANT' | 'VIP'
  status?: 'ACTIVE' | 'BANNED'
}

export interface AdminWalletUpdatePayload {
  /** BigDecimal 字符串。0.00 ~ 100000000.00 */
  balance?: string
  /** 0 ~ 1_000_000_000 */
  points?: number
  reason: string
  /** Retries of the same business operation must reuse this UUID. */
  idempotencyKey: string
}

export async function fetchAdminUsers(
  query: AdminUserListQuery = {},
  options: ApiRequestOptions = {}
): Promise<SpringPage<AdminUserView>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<SpringPage<AdminUserApiView>>(
      '/api/v1/admin/users',
      buildOptions({
        apiBase: options.apiBase,
        signal: options.signal,
        query: {
          keyword: query.keyword,
          page: query.page,
          size: query.size
        }
      })
    ),
    'api.admin.fetchAdminUsers'
  )
  return mapAdminUserPage(page)
}

export async function fetchAdminUserDetail(
  id: ApiId,
  options: ApiRequestOptions = {}
): Promise<AdminUserView> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const user = await unwrap(
    () => fetcher<AdminUserApiView>(
      `/api/v1/admin/users/${encodeURIComponent(normalizeId(id, 'user id'))}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })
    ),
    'api.admin.fetchAdminUserDetail'
  )
  return mapAdminUserView(user)
}

export async function updateAdminUser(
  id: ApiId,
  payload: AdminUserUpdatePayload,
  options: ApiRequestOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<string>(
      `/api/v1/admin/users/${encodeURIComponent(normalizeId(id, 'user id'))}`,
      buildOptions({ apiBase: options.apiBase, method: 'PATCH', body: payload, signal: options.signal })
    ),
    'api.admin.updateAdminUser'
  )
}

export async function updateAdminUserWallet(
  id: ApiId,
  payload: AdminWalletUpdatePayload,
  options: ApiRequestOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<string>(
      `/api/v1/admin/users/${encodeURIComponent(normalizeId(id, 'user id'))}/wallet`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: payload, signal: options.signal })
    ),
    'api.admin.updateAdminUserWallet'
  )
}
