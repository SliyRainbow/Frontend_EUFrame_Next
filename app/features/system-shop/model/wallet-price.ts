/**
 * 系统商城（装扮、内容通行证）共用的钱包标价：积分价、余额价至少一个，用钱包里的积分或余额付。
 *
 * <p>余额不够先去钱包充值——充值走的是商城那条在线支付，所以系统商城与商户商城是同一个钱包、同一条收款通道。</p>
 *
 * <p>金额是 BigDecimal 序列化出的字符串（如 "6.00"），比较走 utils/amount 的精确运算，不转 number。</p>
 */
import { compareAmounts } from '../../../utils/amount'

/** 用钱包里的哪种资产付。 */
export type WalletPaymentMethod = 'POINTS' | 'BALANCE'

/** 一件按钱包标价的东西。 */
export interface WalletPriced {
  /** 积分价，null 为不收积分 */
  pricePoints: number | null
  /** 余额价（元），null 为不收余额 */
  priceAmount: string | null
}

/** 买家手里有多少：资料接口给的积分与余额。 */
export interface WalletFunds {
  points: string | number
  balance: string
}

/** 收哪几种付款方式，积分在前。 */
export function paymentMethodsOf(priced: WalletPriced): WalletPaymentMethod[] {
  const methods: WalletPaymentMethod[] = []
  if (priced.pricePoints !== null) methods.push('POINTS')
  if (priced.priceAmount !== null) methods.push('BALANCE')
  return methods
}

/**
 * 用这种方式付要多少，写成提交给后端的确认价：积分是整数，余额是元。
 * 后端只拿它核对「买家看到的价还是不是这个」，扣多少永远按库里的标价。
 */
export function confirmedPriceOf(priced: WalletPriced, method: WalletPaymentMethod): string | null {
  if (method === 'POINTS') return priced.pricePoints === null ? null : String(priced.pricePoints)
  return priced.priceAmount
}

/** 钱包里的钱够不够用这种方式付。不收这种方式的一律算不够。 */
export function canAfford(priced: WalletPriced, method: WalletPaymentMethod, funds: WalletFunds): boolean {
  if (method === 'POINTS') return priced.pricePoints !== null
    && (compareAmounts(String(funds.points), String(priced.pricePoints)) ?? -1) >= 0
  if (priced.priceAmount === null) return false
  const comparison = compareAmounts(funds.balance, priced.priceAmount)
  return comparison !== null && comparison >= 0
}
