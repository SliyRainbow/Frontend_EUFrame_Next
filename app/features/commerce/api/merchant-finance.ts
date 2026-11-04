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
} from './settlement-mapping'
import type {
  MerchantFunds,
  PayoutAccount,
  PayoutAccountInput,
  Settlement,
  Withdrawal,
  WithdrawalPolicy
} from '../model/settlement'

/**
 * 店主的钱：结算概况与结算记录、收款账户、提现。
 *
 * <p>与订单、售后接口一样不接受 merchantId——哪家店由登录者的商户身份决定。店铺被平台暂停或关闭也照常能看、
 * 能提现：结算到手的钱是店铺挣的，后端不按店铺状态拦。</p>
 *
 * <p>id 与金额的归一化交给 settlement-mapping（与平台侧共用一份）；能不能申请、能不能撤回看
 * model/settlement.ts 的判定函数，后端仍是最终裁判（不满足时回 409/400）。</p>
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

const BASE_PATH = '/api/commerce/merchant'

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

/** 本店的收款账户（打码后的样子）；还没设时后端给 `data: null`——「还没设」是正常状态，不是错误。 */
export async function fetchPayoutAccount(
  options: MerchantFinanceRequestOptions = {}
): Promise<PayoutAccount | null> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const account = await unwrap(
    () => fetcher<PayoutAccount | null>(`${BASE_PATH}/payout-account`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchPayoutAccount'
  )
  return account ?? null
}

/**
 * 整份替换收款账户，回来的是打码后的样子（完整账号写进去就不再回给前端）。
 * 支付宝没有开户行：表单里留着的开户行不送上去，免得后端存一份用不上的值。
 * 已经申请的提现不受影响——它们存的是申请那一刻的账户。
 */
export async function savePayoutAccount(
  input: PayoutAccountInput,
  options: MerchantFinanceRequestOptions = {}
): Promise<PayoutAccount> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<PayoutAccount>(`${BASE_PATH}/payout-account`, buildOptions({
      apiBase: options.apiBase,
      method: 'PUT',
      body: {
        method: input.method,
        holderName: input.holderName,
        accountNo: input.accountNo,
        bankName: input.method === 'BANK_CARD' ? input.bankName : null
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
 * 申请或撤回时，页面上的数已经过时了：已有一笔在处理、可提现不够、还没设收款账户、平台已经开始打款
 * （都是 409），或者单笔下限刚被平台调高（400 below_minimum，页面按旧下限放行了）。
 * 调用方据此重拉概况与记录，按钮跟着变；后端的说法照常由全局错误钩子提示。
 */
export function isWithdrawalStale(error: unknown): boolean {
  return error instanceof ApiError
    && (error.code === 409 || error.messageKey === 'commerce.withdrawal.below_minimum')
}
