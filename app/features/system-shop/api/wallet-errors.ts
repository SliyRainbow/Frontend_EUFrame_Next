import { ApiError } from '../../../services/http'

/**
 * 钱不够（400 wallet.balance_insufficient）：钱包刚被别处花了。系统商城的购买框据此就地说清楚、给充值入口，
 * 不弹通用的错误提示。后端整笔回滚，什么都没扣。
 */
export function isInsufficientFundsError(error: unknown): boolean {
  return error instanceof ApiError && error.messageKey === 'wallet.balance_insufficient'
}
