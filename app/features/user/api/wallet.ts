/**
 * 钱包流水服务：对接 euframe-user 的余额/积分流水端点。
 *
 * 后端契约：
 *   GET /api/v1/me/wallet/records?page&size&type
 *     -> ApiData<SpringPage<WalletTransactionVO>>
 *
 * BALANCE 合并充值状态与收支；未入账充值的 amount 为 null。POINTS 只含积分收支。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher, type SpringPage } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'

export type WalletRechargeStatus = 'CREATED' | 'PAID' | 'REFUNDED' | 'CLOSED' | 'FAILED'

export type WalletTransactionType = 'BALANCE' | 'POINTS'

export interface WalletTransactionVO {
  id: string
  userId: string
  type: WalletTransactionType
  /** 金额。BALANCE 用 BigDecimal 字符串，POINTS 用整数；前端按 type 做格式化 */
  amount: string | number | null
  balanceAfter?: string | null
  recharge?: { payNo: string, status: WalletRechargeStatus, channel: string, amount: string } | null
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
      '/api/v1/me/wallet/records',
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
