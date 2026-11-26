import { formatMoneyAmount } from '../../../utils/amount'
import { commissionPercent } from '../model/merchant-admin'
import type { PayoutMethod, Withdrawal, WithdrawalStatus } from '../model/settlement'

/**
 * 店主「资金」页的展示辅助：金额与积分怎么写、到账账户怎么说、提现状态的名字与语气、走过了哪几步。
 *
 * <p>只管「怎么说」，不管「能不能做」——按钮亮不亮、置灰时说什么只看 model/settlement.ts 的判定函数。
 * 金额一律走 formatMoneyAmount（十进制字符串补足分位），抽成比例在十进制字符串上移小数点，都不经浮点。</p>
 */

type Translate = (key: string, values?: Record<string, unknown>) => string

const PREFIX = 'merchant.finance'

/** 「¥120.50」；没有或不认得的金额写成「—」，不把「查不到」说成「¥0.00」。 */
export function moneyLabel(amount: string | null, t: Translate): string {
  const formatted = formatMoneyAmount(amount)
  return formatted === '—' ? formatted : t(`${PREFIX}.money`, { amount: formatted })
}

/** 「600 积分」。 */
export function pointsLabel(points: number, t: Translate): string {
  return t(`${PREFIX}.points`, { points })
}

export function payoutMethodLabel(method: PayoutMethod, t: Translate): string {
  return t(`${PREFIX}.method.${method.toLowerCase()}`)
}

/**
 * 打码后的到账账户：「支付宝 **** 6789」「银行卡 · 招商银行 **** 1234」。
 * 收款账户与提现记录（申请那一刻的快照）共用；户名不在这里——提现记录里本来就没有。
 */
export function maskedAccountLabel(
  method: PayoutMethod,
  accountMask: string,
  bankName: string | null,
  t: Translate
): string {
  const methodLabel = payoutMethodLabel(method, t)
  return bankName
    ? t(`${PREFIX}.accountLineWithBank`, { method: methodLabel, bank: bankName, mask: accountMask })
    : t(`${PREFIX}.accountLine`, { method: methodLabel, mask: accountMask })
}

export function withdrawalStatusLabel(status: WithdrawalStatus, t: Translate): string {
  return t(`${PREFIX}.withdrawals.status.${status.toLowerCase()}`)
}

/**
 * 状态徽标的语气：排队等人处理的用琥珀色，打款中用主色，打出去了用绿色，被驳回用错误色，撤回中性。
 * 写成 Record<WithdrawalStatus, …>：将来加状态漏了这里编译就会红。
 */
const WITHDRAWAL_TONES: Record<WithdrawalStatus, string> = {
  REQUESTED: 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]',
  PROCESSING: 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]',
  PAID: 'bg-[var(--md-custom-color-success-container)] text-[var(--md-custom-color-on-success-container)]',
  REJECTED: 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]',
  CANCELLED: 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]'
}

export function withdrawalStatusTone(status: WithdrawalStatus): string {
  return WITHDRAWAL_TONES[status]
}

/** 办结的那一步怎么说：打款、驳回、撤回各一句；还没办结的状态不在表里。 */
const CLOSING_KEYS: Partial<Record<WithdrawalStatus, string>> = {
  PAID: 'paid',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled'
}

/** 一笔提现走过的一步：文案键（带 `{time}` 占位）与时刻。 */
export interface WithdrawalMoment {
  key: string
  labelKey: string
  at: string
}

/** 一笔提现走过了哪几步：申请、开始打款、办结（打款 / 驳回 / 撤回）；没走到的不列。 */
export function withdrawalMoments(
  withdrawal: Pick<Withdrawal, 'status' | 'requestedAt' | 'processingAt' | 'closedAt'>
): WithdrawalMoment[] {
  const moments: WithdrawalMoment[] = [
    { key: 'requested', labelKey: `${PREFIX}.withdrawals.moments.requested`, at: withdrawal.requestedAt }
  ]
  if (withdrawal.processingAt) {
    moments.push({ key: 'processing', labelKey: `${PREFIX}.withdrawals.moments.processing`, at: withdrawal.processingAt })
  }
  const closing = CLOSING_KEYS[withdrawal.status]
  if (closing && withdrawal.closedAt) {
    moments.push({ key: closing, labelKey: `${PREFIX}.withdrawals.moments.${closing}`, at: withdrawal.closedAt })
  }
  return moments
}

/** 结算时的抽成比例：「5%」；没给或不认得时为 null，由调用方兜底。 */
export function commissionRateLabel(rate: string | null, t: Translate): string | null {
  const percent = commissionPercent(rate)
  return percent === null ? null : t(`${PREFIX}.settlements.rate`, { percent })
}

/**
 * 「全部提现」填进输入框的金额：补足两位小数的十进制字符串，与店主手填的同一形态。
 * 万一后端给了认不得的精度，原样填进去，交给金额校验去说。
 */
export function fullWithdrawalAmount(available: string): string {
  const formatted = formatMoneyAmount(available)
  return formatted === '—' ? available : formatted
}
