import { compareAmounts } from '../../../utils/amount'
import type { PaymentMethod } from './order'

/**
 * 商户结算与提现领域模型及前端状态派生规则。
 *
 * <p>枚举取值与后端 {@code PayoutMethod}、{@code WithdrawalStatus} 保持一致。
 * 前端状态派生函数仅用于控制界面交互可用性，最终状态流转与并发约束统一由后端领域层裁决。</p>
 *
 * <p>为避免 JavaScript 双精度浮点精度丢失，所有主键与金额字段统一使用字符串表示。</p>
 */

/** 收款方式：支付宝（实名 + 账号），或银行卡（户名 + 卡号 + 开户行）。 */
export type PayoutMethod = 'ALIPAY' | 'BANK_CARD'

/**
 * REQUESTED 排队等平台打款（店主还能撤回）→ PROCESSING 平台管理员取了收款账户、正在人工转账
 * （店主不能撤回，只有这位管理员能登记或驳回）→ PAID 已打款；任何还没办结的都可能被驳回 REJECTED；
 * 排队时店主撤回 CANCELLED。驳回与撤回的钱回到可提现。
 */
export type WithdrawalStatus = 'REQUESTED' | 'PROCESSING' | 'PAID' | 'REJECTED' | 'CANCELLED'

/**
 * 一家店的钱。店主的结算概况与平台看店铺资金是同一个口径（后端 `SettlementSummary` / `MerchantFundsView`）。
 * 可提现 = 累计结算所得 − 提现中 − 已提现。
 */
export interface MerchantFunds {
  /** 累计结算到手的钱（已扣抽成，提现从这里出）。 */
  settledNetAmount: string
  /** 累计被平台抽成的钱。 */
  settledCommissionAmount: string
  /** 累计记给店主的积分（积分付的单不抽成，结算时全额记给店主）。 */
  settledPoints: number
  settledOrders: number
  /** 已付款、还没结算的钱：还在路上的、售后中的、收货不满 7 天的。 */
  pendingAmount: string
  pendingPoints: number
  /** 已申请、还没办结的提现（排队与打款中）。 */
  withdrawingAmount: string
  /** 平台已经打出去的提现。 */
  withdrawnAmount: string
  availableAmount: string
}

/** 一张单的结算。积分付的单只有 points，余额与现金付的单只有那四个金额。 */
export interface Settlement {
  id: string
  orderId: string
  /** 订单号；订单查不到（不该发生）时为 null。 */
  orderNo: string | null
  paymentMethod: PaymentMethod
  /** 成交额（含运费）。 */
  grossAmount: string | null
  /** 其中的运费：不抽成，原样归店铺。 */
  shippingAmount: string | null
  /** 结算那一刻店铺分级的抽成比例，如 "0.05"；之后调分级不改写它。 */
  commissionRate: string | null
  commissionAmount: string | null
  netAmount: string | null
  points: number | null
  settledAt: string
}

/** 商户收款账户脱敏视图（仅返回首字与尾号，完整账号落库后不再回传前端）。 */
export interface PayoutAccount {
  method: PayoutMethod
  holderName: string
  accountMask: string
  /** 开户支行名称，仅银行卡方式下非空。 */
  bankName: string | null
}

/** 保存收款账户请求负载：全量覆盖当前收款配置，并强制校验当前账号登录密码。 */
export interface PayoutAccountInput {
  method: PayoutMethod
  holderName: string
  accountNo: string
  bankName: string | null
  currentPassword: string
}

/** 提现规则（站点设置）。 */
export interface WithdrawalPolicy {
  /** 单笔不少于这个金额（元）。 */
  minAmount: string
}

/** 店主看到的一笔提现。收款账户是申请那一刻的快照，只露打码后的账号。 */
export interface Withdrawal {
  id: string
  withdrawalNo: string
  amount: string
  status: WithdrawalStatus
  payoutMethod: PayoutMethod
  accountMask: string
  bankName: string | null
  requestedAt: string
  /** 平台开始打款的时刻（此后不能撤回）；没开始为 null。 */
  processingAt: string | null
  /** 打款、驳回或撤回的时刻；还没办结为 null。 */
  closedAt: string | null
  /** 打款流水号或备注；只有已打款的有。 */
  paymentReference: string | null
  /** 驳回原因；只有被驳回的有。 */
  rejectReason: string | null
}

/** 平台看到的一笔提现：多了店铺与经办人。 */
export interface AdminWithdrawal extends Withdrawal {
  merchantId: string
  /** 店铺名；查不到时为 null，展示层兜底。 */
  merchantName: string | null
  /** 经办人：认领（开始打款）或驳回它的管理员；还在排队、或店主撤回的为 null。 */
  handledBy: string | null
}

/** 开始打款时拿到的：提现本身，加上申请那一刻收款账户的户名与完整账号。只在打款弹窗里用，不进任何缓存。 */
export interface WithdrawalPayout {
  withdrawal: AdminWithdrawal
  holderName: string
  accountNo: string
}

/** 收款账户与重认证字段长度上限，与后端收款契约保持一致。 */
export const PAYOUT_HOLDER_NAME_MAX_LENGTH = 60
export const PAYOUT_ACCOUNT_NO_MAX_LENGTH = 64
export const PAYOUT_BANK_NAME_MAX_LENGTH = 80
export const PAYOUT_PASSWORD_MAX_LENGTH = 64
/** 打款流水号、驳回原因的长度上限，与后端 `MerchantWithdrawal` 一致。 */
export const PAYMENT_REFERENCE_MAX_LENGTH = 100
export const WITHDRAWAL_REJECT_REASON_MAX_LENGTH = 300

/** 还没办结（排队或打款中）：一家店同时至多一笔，这时不能再申请。 */
export function isWithdrawalPending(status: WithdrawalStatus): boolean {
  return status === 'REQUESTED' || status === 'PROCESSING'
}

/** 店主能否撤回：平台开始打款之前。 */
export function merchantCanCancelWithdrawal(withdrawal: Pick<Withdrawal, 'status'>): boolean {
  return withdrawal.status === 'REQUESTED'
}

/**
 * 平台对一笔提现能做什么（与后端 `MerchantWithdrawal` 同一规则）：
 * - `start`：还在排队——开始打款（取收款账户并认领），或直接驳回；
 * - `continue`：这位管理员认领的、正在打款——再取账户、登记打款、或驳回；
 * - `takenByOther`：别的管理员认领的——什么都不能做，只能看是谁在处理（钱转没转只有经办人知道）；
 * - `null`：已经办结。
 */
export type WithdrawalAdminState = 'start' | 'continue' | 'takenByOther' | null

export function withdrawalAdminState(
  withdrawal: Pick<AdminWithdrawal, 'status' | 'handledBy'>,
  currentAdminId: string | null
): WithdrawalAdminState {
  if (withdrawal.status === 'REQUESTED') return 'start'
  if (withdrawal.status !== 'PROCESSING') return null
  return currentAdminId !== null && withdrawal.handledBy === currentAdminId ? 'continue' : 'takenByOther'
}

/**
 * 店主现在能不能申请提现、不能的话为什么（按钮置灰时给的提示）：
 * 没设收款账户、已有一笔还没办结、可提现不够单笔下限。金额本身合不合规由表单另判（`withdrawalAmountProblem`）。
 */
export type WithdrawalBlocker = 'accountMissing' | 'pendingExists' | 'belowMinimum' | null

export function withdrawalBlocker(
  account: PayoutAccount | null,
  funds: Pick<MerchantFunds, 'withdrawingAmount' | 'availableAmount'>,
  policy: WithdrawalPolicy
): WithdrawalBlocker {
  if (account === null) return 'accountMissing'
  if (compareAmounts(funds.withdrawingAmount, '0') === 1) return 'pendingExists'
  if (compareAmounts(funds.availableAmount, policy.minAmount) === -1) return 'belowMinimum'
  return null
}

/**
 * 店主填的提现金额有什么问题（与后端校验同一规则）：不是正数或超过两位小数、低于下限、超过可提现。
 * 金额按十进制精确比较（与购物车同一个 compareAmounts），只用于提示；最终以后端为准。
 */
export type WithdrawalAmountProblem = 'invalid' | 'belowMinimum' | 'exceedsAvailable' | null

export function withdrawalAmountProblem(
  input: string,
  available: string,
  policy: WithdrawalPolicy
): WithdrawalAmountProblem {
  const trimmed = input.trim()
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed) || compareAmounts(trimmed, '0') !== 1) return 'invalid'
  if (compareAmounts(trimmed, policy.minAmount) === -1) return 'belowMinimum'
  if (compareAmounts(trimmed, available) === 1) return 'exceedsAvailable'
  return null
}
