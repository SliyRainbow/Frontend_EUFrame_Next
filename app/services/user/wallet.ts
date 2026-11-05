/**
 * 钱包流水服务：对接 euframe-user 的余额/积分流水端点。
 *
 * 后端契约：
 *   GET /api/users/me/wallet/history?page&size&type
 *     -> Result<SpringPage<WalletTransactionVO>>
 *
 * type 可选筛选 'BALANCE' | 'POINTS'；不传则返回全部。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher, type SpringPage } from '../http'
import { normalizeId, type ApiId } from '../../utils/id'

export type WalletTransactionType = 'BALANCE' | 'POINTS'

export interface WalletTransactionVO {
  id: string
  userId: string
  type: WalletTransactionType
  /** 金额。BALANCE 用 BigDecimal 字符串，POINTS 用整数；前端按 type 做格式化 */
  amount: string | number
  description: string | null
  createTime: string
}

type WalletTransactionApiDTO = Omit<WalletTransactionVO, 'id' | 'userId'> & {
  id: ApiId
  userId: ApiId
}

function mapWalletTransaction(value: WalletTransactionApiDTO): WalletTransactionVO {
  return {
    ...value,
    id: normalizeId(value.id, 'wallet transaction id'),
    userId: normalizeId(value.userId, 'wallet user id')
  }
}

function mapWalletPage(page: SpringPage<WalletTransactionApiDTO>): SpringPage<WalletTransactionVO> {
  return { ...page, content: (page.content ?? []).map(mapWalletTransaction) }
}

export interface WalletServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
  /** Cookie 鉴权下无需传——保留兼容非浏览器调用方 */
  token?: string
}

export interface WalletHistoryRequest {
  page?: number
  size?: number
  type?: WalletTransactionType
}

export async function fetchWalletHistory(
  request: WalletHistoryRequest,
  options: WalletServiceOptions
): Promise<SpringPage<WalletTransactionVO>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<SpringPage<WalletTransactionApiDTO>>(
      '/api/users/me/wallet/history',
      buildOptions({
        apiBase: options.apiBase,
        token: options.token,
        signal: options.signal,
        query: { page: request.page, size: request.size, type: request.type }
      })
    ),
    'api.user.fetchWalletHistory'
  ).then(mapWalletPage)
}
