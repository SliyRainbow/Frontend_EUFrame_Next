/**
 * 系统商城（装扮、内容通行证）共用的钱包标价：仅支持积分支付。
 *
 * <p>积分比较走 utils/amount 的精确运算，不经 number 精度损失。</p>
 */
import { compareAmounts } from '../../../utils/amount'

/** 用钱包里的哪种资产付。 */
export type WalletPaymentMethod = 'POINTS'

/** 一件按钱包标价的东西。 */
export interface WalletPriced {
  /** 积分价，null 为不收积分 */
  pricePoints: number | null
}

/** 买家手里有多少：资料接口给的积分。 */
export interface WalletFunds {
  points: string | number
}

/** 收哪几种付款方式。 */
export function paymentMethodsOf(priced: WalletPriced): WalletPaymentMethod[] {
  return priced.pricePoints !== null ? ['POINTS'] : []
}

/**
 * 用这种方式付要多少，写成提交给后端的确认价（积分整数）。
 * 后端只拿它核对「买家看到的价还是不是这个」，扣多少永远按库里的标价。
 */
export function confirmedPriceOf(priced: WalletPriced, method: WalletPaymentMethod): string | null {
  return method === 'POINTS' && priced.pricePoints !== null ? String(priced.pricePoints) : null
}

/** 钱包里的积分够不够用这种方式付。不收这种方式的一律算不够。 */
export function canAfford(priced: WalletPriced, method: WalletPaymentMethod, funds: WalletFunds): boolean {
  return method === 'POINTS'
    && priced.pricePoints !== null
    && (compareAmounts(String(funds.points), String(priced.pricePoints)) ?? -1) >= 0
}
