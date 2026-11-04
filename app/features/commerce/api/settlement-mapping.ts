import { normalizeId, type ApiId } from '../../../utils/id'
import { normalizeAmount, type ApiAmount } from '../../../utils/amount'
import type {
  AdminWithdrawal,
  MerchantFunds,
  Settlement,
  Withdrawal,
  WithdrawalPayout,
  WithdrawalPolicy
} from '../model/settlement'

/**
 * 结算与提现的线上形态 → 模型的归一化。店主与平台拿到的是后端同一套视图，映射只写这一处：
 * id 的 number→string（Long 超过 2^53 丢精度），金额的 number→string（BigDecimal 线上是 JSON number）。
 *
 * <p>账上的金额（结算合计、提现金额）后端一定会给；缺了就是契约坏了，按 0 显示会把「查不到」说成「没有钱」，
 * 所以这里直接报错，交给调用方的错误提示。</p>
 */

type AmountsOf<T, K extends keyof T> = Omit<T, K> & { [P in K]: ApiAmount }

export type MerchantFundsApiView = AmountsOf<MerchantFunds,
  'settledNetAmount' | 'settledCommissionAmount' | 'pendingAmount' | 'withdrawingAmount' | 'withdrawnAmount'
  | 'availableAmount'>

export type SettlementApiView = AmountsOf<Omit<Settlement, 'id' | 'orderId'>,
  'grossAmount' | 'shippingAmount' | 'commissionRate' | 'commissionAmount' | 'netAmount'> & {
    id: ApiId
    orderId: ApiId
  }

export type WithdrawalApiView = AmountsOf<Omit<Withdrawal, 'id'>, 'amount'> & { id: ApiId }

export type AdminWithdrawalApiView = AmountsOf<Omit<AdminWithdrawal, 'id' | 'merchantId' | 'handledBy'>, 'amount'> & {
  id: ApiId
  merchantId: ApiId
  handledBy: ApiId | null
}

export interface WithdrawalPayoutApiView {
  withdrawal: AdminWithdrawalApiView
  holderName: string
  accountNo: string
}

export interface WithdrawalPolicyApiView {
  minAmount: ApiAmount
}

function requiredAmount(value: ApiAmount, field: string): string {
  const amount = normalizeAmount(value)
  if (amount === null) throw new Error(`${field} is required`)
  return amount
}

export function mapMerchantFunds(view: MerchantFundsApiView): MerchantFunds {
  return {
    ...view,
    settledNetAmount: requiredAmount(view.settledNetAmount, 'settled net amount'),
    settledCommissionAmount: requiredAmount(view.settledCommissionAmount, 'settled commission amount'),
    pendingAmount: requiredAmount(view.pendingAmount, 'pending amount'),
    withdrawingAmount: requiredAmount(view.withdrawingAmount, 'withdrawing amount'),
    withdrawnAmount: requiredAmount(view.withdrawnAmount, 'withdrawn amount'),
    availableAmount: requiredAmount(view.availableAmount, 'available amount')
  }
}

export function mapSettlement(view: SettlementApiView): Settlement {
  return {
    ...view,
    id: normalizeId(view.id, 'settlement id'),
    orderId: normalizeId(view.orderId, 'settlement order id'),
    grossAmount: normalizeAmount(view.grossAmount),
    shippingAmount: normalizeAmount(view.shippingAmount),
    commissionRate: normalizeAmount(view.commissionRate),
    commissionAmount: normalizeAmount(view.commissionAmount),
    netAmount: normalizeAmount(view.netAmount)
  }
}

export function mapWithdrawal(view: WithdrawalApiView): Withdrawal {
  return {
    ...view,
    id: normalizeId(view.id, 'withdrawal id'),
    amount: requiredAmount(view.amount, 'withdrawal amount')
  }
}

export function mapAdminWithdrawal(view: AdminWithdrawalApiView): AdminWithdrawal {
  return {
    ...view,
    id: normalizeId(view.id, 'withdrawal id'),
    merchantId: normalizeId(view.merchantId, 'withdrawal merchant id'),
    handledBy: view.handledBy == null ? null : normalizeId(view.handledBy, 'withdrawal handler id'),
    amount: requiredAmount(view.amount, 'withdrawal amount')
  }
}

export function mapWithdrawalPayout(view: WithdrawalPayoutApiView): WithdrawalPayout {
  return { ...view, withdrawal: mapAdminWithdrawal(view.withdrawal) }
}

export function mapWithdrawalPolicy(view: WithdrawalPolicyApiView): WithdrawalPolicy {
  return { minAmount: requiredAmount(view.minAmount, 'minimum withdrawal amount') }
}
