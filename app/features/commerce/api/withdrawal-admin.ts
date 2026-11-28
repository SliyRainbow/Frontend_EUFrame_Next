import { ApiError, buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import {
  mapAdminWithdrawal,
  mapWithdrawalPayout,
  type AdminWithdrawalApiView,
  type WithdrawalPayoutApiView
} from './settlement-mapping'
import type { AdminWithdrawal, WithdrawalPayout, WithdrawalStatus } from '../model/settlement'

/**
 * 管理后台的提现打款台接口：店铺把结算所得申请提现，平台在系统外人工转账（支付宝 / 网银），在这里认领、登记或驳回。
 *
 * <p><strong>同一笔钱不能打两次。</strong>{@link startWithdrawalPayout} 取出收款账户明文的同时认领这笔提现：
 * 此后店主不能撤回，只有认领的这位管理员能登记打款或驳回（钱转没转只有经办人知道），他可以再取一次账户；
 * 还在排队的，任何管理员都能直接驳回。按钮该不该亮看 model/settlement.ts 的 `withdrawalAdminState`，
 * 后端仍是最终裁判。只给管理员。</p>
 *
 * <p>收款账户明文只出现在 {@link startWithdrawalPayout} 的返回里：调用方只把它放进打款弹窗的组件状态，
 * 不进地址栏、store、本地存储与日志。响应统一过 settlement-mapping.ts。</p>
 */
export interface AdminWithdrawalRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

export interface AdminWithdrawalPage {
  content: AdminWithdrawal[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

const BASE_PATH = '/api/v1/admin/commerce/withdrawals'

/** 某一状态的提现，先申请的在前。排队等打款的是 REQUESTED；page 从 1 起，size 不超过 100。 */
export async function fetchAdminWithdrawals(
  params: { status: WithdrawalStatus; page: number; size: number },
  options: AdminWithdrawalRequestOptions = {}
): Promise<AdminWithdrawalPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<Omit<AdminWithdrawalPage, 'content'> & { content: AdminWithdrawalApiView[] }>(BASE_PATH, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: { status: params.status, page: params.page, size: params.size }
    })),
    'api.commerce.fetchAdminWithdrawals'
  )
  return { ...page, content: page.content.map(mapAdminWithdrawal) }
}

/**
 * 开始打款：认领这笔提现（店主不能再撤回），并给出去打款要用的户名与完整账号。没有请求体。
 * 同一位管理员再取一次是允许的（比如转账页关掉了）；别的管理员认领了的回 409 taken_by_other，
 * 已经办结的回 409 invalid_transition。
 */
export async function startWithdrawalPayout(
  withdrawalId: string,
  options: AdminWithdrawalRequestOptions = {}
): Promise<WithdrawalPayout> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const view = await unwrap(
    () => fetcher<WithdrawalPayoutApiView>(`${BASE_PATH}/${encodeURIComponent(withdrawalId)}/payout`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })),
    'api.commerce.startWithdrawalPayout'
  )
  return mapWithdrawalPayout(view)
}

/**
 * 已经人工转账：登记打款流水号或备注（必填，至多 100 字），这笔提现办结为已打款，店主会收到通知。
 * 只有认领它的管理员能登记；还没开始打款就登记回 409 not_processing。
 */
export async function markWithdrawalPaid(
  withdrawalId: string,
  paymentReference: string,
  options: AdminWithdrawalRequestOptions = {}
): Promise<AdminWithdrawal> {
  return post(withdrawalId, 'paid', { paymentReference }, options, 'api.commerce.markWithdrawalPaid')
}

/**
 * 驳回：原因必填（至多 300 字），写给店主看；钱回到可提现。
 * 还在排队的哪位管理员都能驳回；已经开始打款的，只有认领它的管理员能驳回。
 */
export async function rejectWithdrawal(
  withdrawalId: string,
  reason: string,
  options: AdminWithdrawalRequestOptions = {}
): Promise<AdminWithdrawal> {
  return post(withdrawalId, 'reject', { reason }, options, 'api.commerce.rejectWithdrawal')
}

/**
 * 页面是按旧状态画的：别的管理员先认领了、已经办结、还没开始打款就登记（409），或这笔提现不在了（404）。
 * 调用方据此重拉。认状态码而不细分 messageKey：每一种都是「页面过时了」；
 * 400（流水号、原因没填）不算——那是表单的事。
 */
export function isWithdrawalStale(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 409 || error.status === 404)
}

/** 登记与驳回的形状一致（POST 到子路径、回提现视图），抽出来免得写两遍。 */
async function post(
  withdrawalId: string,
  action: string,
  body: Record<string, string>,
  options: AdminWithdrawalRequestOptions,
  operation: string
): Promise<AdminWithdrawal> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const view = await unwrap(
    () => fetcher<AdminWithdrawalApiView>(`${BASE_PATH}/${encodeURIComponent(withdrawalId)}/${action}`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body, signal: options.signal })),
    operation
  )
  return mapAdminWithdrawal(view)
}
