import type { MerchantStatus } from './merchant-workspace'

export type { MerchantStatus }

/**
 * 管理后台看到的店铺、处置记录与抽成分级（后端 `AdministerMerchantUseCase` 的三个视图）。
 *
 * <p>id 一律字符串（Long 可能超出 2^53）；抽成比例是 BigDecimal 小数（0.0500 即 5%），
 * 以十进制字符串保存，展示时才换算成百分比，不经浮点。</p>
 */

/** 平台对店铺的处置动作，取值与后端 `MerchantEvent.Action` 一一对应。 */
export type MerchantEventAction = 'SUSPEND' | 'REACTIVATE' | 'CLOSE' | 'CHANGE_TIER'

export interface AdminMerchant {
  id: string
  ownerUserId: string
  /** 店主的展示名；账号已注销时为 null。 */
  ownerName: string | null
  /** 店主的个人头像；未设置或账号已注销时为 null。 */
  ownerAvatarUrl?: string | null
  displayName: string
  summary: string | null
  /** 生效的店铺头像（自己设的，否则店主的个人头像）；都没有时为 null。 */
  avatarUrl: string | null
  status: MerchantStatus
  tierCode: string
  /** 分级的展示名；分级被删掉（数据异常）时为 null，展示层退回分级代码。 */
  tierName: string | null
  /** 现金成交的抽成比例（0.0500 = 5%）；积分付款不抽成。分级查不到时为 null。 */
  commissionRate: string | null
}

/** 一次处置：谁、何时、为什么，把什么从什么改成了什么。先发生的在前。 */
export interface MerchantEvent {
  id: string
  action: MerchantEventAction
  /** 处置前的值：状态类动作是状态名，调整分级是分级代码。 */
  fromValue: string
  toValue: string
  actorUserId: string
  /** 处置人的展示名；账号已注销时为 null。 */
  actorName: string | null
  /** 暂停与关店必填（店主看得到，也是申诉的依据）；其余可空。 */
  reason: string | null
  createdAt: string
}

export interface MerchantTier {
  code: string
  displayName: string
  /** 现金成交的抽成比例（积分付款不抽成）。 */
  commissionRate: string | null
  description: string | null
}

/** 处置原因的长度上限，与后端 `MerchantEvent.REASON_MAX_LENGTH` 一致。 */
export const MERCHANT_REASON_MAX_LENGTH = 500

/*
 * 状态迁移与后端 `MerchantStatus.canBecome` 同一规则：ACTIVE ⇄ SUSPENDED，二者都可以关店，关店是终态。
 * 调整分级与后端 `Merchant.withTier` 一致：关闭的店不再调整。
 */

export function merchantCanSuspend(status: MerchantStatus): boolean {
  return status === 'ACTIVE'
}

export function merchantCanReactivate(status: MerchantStatus): boolean {
  return status === 'SUSPENDED'
}

export function merchantCanClose(status: MerchantStatus): boolean {
  return status !== 'CLOSED'
}

export function merchantCanChangeTier(status: MerchantStatus): boolean {
  return status !== 'CLOSED'
}

/** 暂停与关店必须写原因（店主看得到）；恢复与调整分级可空。与后端 `Action.requiresReason` 一致。 */
export function merchantActionRequiresReason(action: MerchantEventAction): boolean {
  return action === 'SUSPEND' || action === 'CLOSE'
}

/**
 * 抽成比例换算成百分数的数字部分：'0.0500' → '5'，'0.125' → '12.5'，'1' → '100'。
 * 在十进制字符串上移两位小数点，不经浮点（0.07 * 100 在浮点里是 7.000000000000001）。
 * 非法输入返回 null，由展示层兜底。
 */
export function commissionPercent(rate: string | null | undefined): string | null {
  const match = rate == null ? null : /^(\d+)(?:\.(\d*))?$/.exec(rate.trim())
  if (!match) return null
  const fraction = (match[2] ?? '').padEnd(2, '0')
  const integer = `${match[1]}${fraction.slice(0, 2)}`.replace(/^0+(?=\d)/, '')
  const decimals = fraction.slice(2).replace(/0+$/, '')
  return decimals ? `${integer}.${decimals}` : integer
}
