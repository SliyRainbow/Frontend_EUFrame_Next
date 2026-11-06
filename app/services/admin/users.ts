/**
 * 管理后台用户管理服务。
 *
 * 后端契约（euframe-admin AdminUserController）：
 *   GET  /api/admin/users?keyword&page&size  -> Result<SpringPage<AdminUserView>>
 *   GET  /api/admin/users/{id}               -> Result<AdminUserView>
 *   POST /api/admin/users/{id}/update        -> Result<string>   body: UserUpdateReq
 *   POST /api/admin/users/{id}/wallet        -> Result<string>   body: WalletUpdateReq
 *
 * 注意：后端 page 是 1-indexed 查询参数，但响应里的 number 是 0-indexed
 * （Spring Data Page 原生口径），这里如实透传，由 UI 层做映射。
 *
 * 字段口径（与 AdminDTO.AdminUserView 严格对齐）：
 *   - balance 是 BigDecimal，Jackson 序列化成 string，避免 JS Number 精度坑。
 *   - 列表 / 详情接口绝不返回 password；前端类型也不要写 password 字段。
 */
import { buildOptions, getDefaultFetcher, unwrap, type SpringPage } from '../http'
import type { AdminServiceOptions } from './types'
import { normalizeId, type ApiId } from '../../utils/id'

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
  options: AdminServiceOptions = {}
): Promise<SpringPage<AdminUserView>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<SpringPage<AdminUserApiView>>(
      '/api/admin/users',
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
  options: AdminServiceOptions = {}
): Promise<AdminUserView> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const user = await unwrap(
    () => fetcher<AdminUserApiView>(
      `/api/admin/users/${encodeURIComponent(normalizeId(id, 'user id'))}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })
    ),
    'api.admin.fetchAdminUserDetail'
  )
  return mapAdminUserView(user)
}

export async function updateAdminUser(
  id: ApiId,
  payload: AdminUserUpdatePayload,
  options: AdminServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<string>(
      `/api/admin/users/${encodeURIComponent(normalizeId(id, 'user id'))}/update`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: payload, signal: options.signal })
    ),
    'api.admin.updateAdminUser'
  )
}

export async function updateAdminUserWallet(
  id: ApiId,
  payload: AdminWalletUpdatePayload,
  options: AdminServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<string>(
      `/api/admin/users/${encodeURIComponent(normalizeId(id, 'user id'))}/wallet`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: payload, signal: options.signal })
    ),
    'api.admin.updateAdminUserWallet'
  )
}
