import { ApiError, buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import {
  mapMerchantFunds,
  mapSettlement,
  mapWithdrawal,
  mapWithdrawalPolicy,
  type MerchantFundsApiView,
  type SettlementApiView,
  type WithdrawalApiView,
  type WithdrawalPolicyApiView
} from './settlementMapping'
import type {
  MerchantFunds,
  PayoutAccount,
  PayoutAccountInput,
  Settlement,
  Withdrawal,
  WithdrawalPolicy
} from '../model/settlement'

/**
 * 商户资金与结算接口客户端：封装结算汇总、结算流水、收款账户绑定与提现生命周期请求。
 *
 * <p>商户身份由后端根据当前认证主体解析，请求参数不携带 {@code merchantId}；
 * 处于暂停或关闭状态的店铺仍允许查询历史结算并提取已结算资金。</p>
 *
 * <p>主键与十进制金额统一通过 {@code settlementMapping} 归一化为字符串，前端仅执行表单前置校验，
 * 状态冲突与额度校验由后端返回标准 {@code 400}/{@code 409} 问题详情。</p>
 */
export interface MerchantFinanceRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

/** 与后端 `PageResult` 对齐；请求的页码 1 起，回来的 `number` 0 起。 */
export interface MerchantFinancePage<T> {
  content: T[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

export type SettlementPage = MerchantFinancePage<Settlement>
export type WithdrawalPage = MerchantFinancePage<Withdrawal>

type PageApiView<V> = Omit<MerchantFinancePage<unknown>, 'content'> & { content: V[] }

const BASE_PATH = '/api/v1/commerce/merchant'

function mapPage<V, T>(page: PageApiView<V>, map: (view: V) => T): MerchantFinancePage<T> {
  return { ...page, content: page.content.map(map) }
}

/** 资金概况：可提现、提现中、已提现、待结算，以及累计结算所得、抽成与记给店主的积分。 */
export async function fetchSettlementSummary(
  options: MerchantFinanceRequestOptions = {}
): Promise<MerchantFunds> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const summary = await unwrap(
    () => fetcher<MerchantFundsApiView>(`${BASE_PATH}/settlements/summary`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchSettlementSummary'
  )
  return mapMerchantFunds(summary)
}

/** 本店的结算记录，新的在前；size 不超过 60（后端上限）。 */
export async function fetchSettlements(
  params: { page: number; size: number },
  options: MerchantFinanceRequestOptions = {}
): Promise<SettlementPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<PageApiView<SettlementApiView>>(`${BASE_PATH}/settlements`, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: { page: params.page, size: params.size }
    })),
    'api.commerce.fetchSettlements'
  )
  return mapPage(page, mapSettlement)
}

/** 查询当前商户已绑定的脱敏收款账户；尚未配置收款账户时返回 {@code null}。 */
export async function fetchPayoutAccount(
  options: MerchantFinanceRequestOptions = {}
): Promise<PayoutAccount | null> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const account = await unwrap(
    () => fetcher<PayoutAccount | null>(`${BASE_PATH}/payout`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchPayoutAccount'
  )
  return account ?? null
}

/**
 * 全量保存商户收款账户并返回脱敏视图，调用时需携带当前账号登录密码完成敏感操作重认证。
 *
 * <p>当收款方式为支付宝时自动将 {@code bankName} 置为 {@code null}；
 * 历史已提交的提现单保留申请时刻的收款快照，不受后续变更影响。</p>
 */
export async function savePayoutAccount(
  input: PayoutAccountInput,
  options: MerchantFinanceRequestOptions = {}
): Promise<PayoutAccount> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<PayoutAccount>(`${BASE_PATH}/payout`, buildOptions({
      apiBase: options.apiBase,
      method: 'PUT',
      body: {
        method: input.method,
        holderName: input.holderName,
        accountNo: input.accountNo,
        bankName: input.method === 'BANK_CARD' ? input.bankName : null,
        currentPassword: input.currentPassword
      },
      signal: options.signal
    })),
    'api.commerce.savePayoutAccount'
  )
}

/** 提现规则（单笔下限，站点设置）：申请之前就告诉店主，而不是等提交被拒。 */
export async function fetchWithdrawalPolicy(
  options: MerchantFinanceRequestOptions = {}
): Promise<WithdrawalPolicy> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const policy = await unwrap(
    () => fetcher<WithdrawalPolicyApiView>(`${BASE_PATH}/withdrawals/policy`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchWithdrawalPolicy'
  )
  return mapWithdrawalPolicy(policy)
}

/** 本店的提现，新的在前。 */
export async function fetchWithdrawals(
  params: { page: number; size: number },
  options: MerchantFinanceRequestOptions = {}
): Promise<WithdrawalPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<PageApiView<WithdrawalApiView>>(`${BASE_PATH}/withdrawals`, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: { page: params.page, size: params.size }
    })),
    'api.commerce.fetchWithdrawals'
  )
  return mapPage(page, mapWithdrawal)
}

/**
 * 申请提现。金额照店主填的十进制字符串送（去掉首尾空白），不转成 JS number：
 * 后端按 BigDecimal 收，字符串原样进去，不经过一次浮点。
 *
 * <p>没设收款账户（409 account_missing）、已有一笔在处理（409 pending_exists）、可提现不够（409 insufficient）、
 * 低于单笔下限（400 below_minimum）后端都会拒，message 本身就是给人看的。</p>
 */
export async function requestWithdrawal(
  amount: string,
  options: MerchantFinanceRequestOptions = {}
): Promise<Withdrawal> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const withdrawal = await unwrap(
    () => fetcher<WithdrawalApiView>(`${BASE_PATH}/withdrawals`, buildOptions({
      apiBase: options.apiBase,
      method: 'POST',
      body: { amount: amount.trim() },
      signal: options.signal
    })),
    'api.commerce.requestWithdrawal'
  )
  return mapWithdrawal(withdrawal)
}

/** 撤回平台还没开始打款的提现，钱回到可提现；平台已经开始打款时 409 processing。 */
export async function cancelWithdrawal(
  withdrawalId: string,
  options: MerchantFinanceRequestOptions = {}
): Promise<Withdrawal> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const withdrawal = await unwrap(
    () => fetcher<WithdrawalApiView>(`${BASE_PATH}/withdrawals/${encodeURIComponent(withdrawalId)}/cancel`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })),
    'api.commerce.cancelWithdrawal'
  )
  return mapWithdrawal(withdrawal)
}

/**
 * 判断商户提现申请或撤回返回的错误是否代表前端资金/政策快照已过期（409 状态冲突或 400 最低限额调整）。
 */
export function isMerchantWithdrawalStale(error: unknown): boolean {
  return error instanceof ApiError
    && (error.status === 409 || error.code === 'commerce.withdrawal.below_minimum')
}
