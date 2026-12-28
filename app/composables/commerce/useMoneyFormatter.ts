import { useI18n } from '#imports'
import { formatMoneyAmount, type ApiAmount } from '../../utils/amount'

export type MoneyMessageKey = 'admin.commerce.money' | 'pages.market.card.money'

/**
 * 统一按指定 i18n 金额模板（默认后台商贸 `admin.commerce.money`）格式化十进制金额，
 * 避免各商贸组件重复定义 `money()` 包装函数。
 */
export function useMoneyFormatter(key: MoneyMessageKey = 'admin.commerce.money') {
  const { t } = useI18n()
  return (amount: ApiAmount): string => t(key, { amount: formatMoneyAmount(amount) })
}
