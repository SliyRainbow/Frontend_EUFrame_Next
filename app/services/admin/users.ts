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

export interface AdminUserView {
  id: number
  username: string | null
  email: string | null
  phone: string | null
  nickname: string | null
  avatar: string | null
  /** 见后端 User.role 枚举：USER / ADMIN / SUPER_ADMIN / EDITOR / MERCHANT / VIP */
  role: string
  /** 0=BANNED, 1=ACTIVE（与后端 User.status 同口径） */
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

export interface AdminUserUpdatePayload {
  username?: string
  password?: string
  role?: 'USER' | 'ADMIN' | 'SUPER_ADMIN' | 'EDITOR' | 'MERCHANT' | 'VIP'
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
  return unwrap(
    fetcher<SpringPage<AdminUserView>>(
      '/api/admin/users',
      buildOptions({
        apiBase: options.apiBase,
        query: {
          keyword: query.keyword,
          page: query.page,
          size: query.size
        }
      })
    ),
    '用户列表加载失败'
  )
}

export async function fetchAdminUserDetail(
  id: number,
  options: AdminServiceOptions = {}
): Promise<AdminUserView> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<AdminUserView>(
      `/api/admin/users/${id}`,
      buildOptions({ apiBase: options.apiBase })
    ),
    '用户详情加载失败'
  )
}

export async function updateAdminUser(
  id: number,
  payload: AdminUserUpdatePayload,
  options: AdminServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    fetcher<string>(
      `/api/admin/users/${id}/update`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: payload })
    ),
    '用户信息更新失败'
  )
}

export async function updateAdminUserWallet(
  id: number,
  payload: AdminWalletUpdatePayload,
  options: AdminServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    fetcher<string>(
      `/api/admin/users/${id}/wallet`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: payload })
    ),
    '资金变动保存失败'
  )
}
