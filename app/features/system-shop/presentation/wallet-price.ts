import { formatMoneyAmount } from '../../../utils/amount'
import type { WalletFunds, WalletPaymentMethod, WalletPriced } from '../model/wallet-price'

type Translate = (key: string, params?: Record<string, unknown>) => string

const PREFIX = 'systemShop'

/** 某一种付法的价：「500 积分」或「¥6.00」。 */
export function priceLabel(priced: WalletPriced, method: WalletPaymentMethod, t: Translate): string {
  return method === 'POINTS'
    ? t(`${PREFIX}.price.points`, { points: priced.pricePoints ?? 0 })
    : t(`${PREFIX}.price.amount`, { amount: formatMoneyAmount(priced.priceAmount) })
}

/** 货架上的标价：两种都收时写「500 积分 / ¥6.00」。 */
export function priceSummary(priced: WalletPriced, t: Translate): string {
  const parts: string[] = []
  if (priced.pricePoints !== null) parts.push(priceLabel(priced, 'POINTS', t))
  if (priced.priceAmount !== null) parts.push(priceLabel(priced, 'BALANCE', t))
  return parts.join(' / ')
}

/** 钱包里还有多少：「现有 300 积分」或「余额 ¥10.00」。 */
export function fundsLabel(funds: WalletFunds, method: WalletPaymentMethod, t: Translate): string {
  return method === 'POINTS'
    ? t(`${PREFIX}.funds.points`, { points: funds.points })
    : t(`${PREFIX}.funds.balance`, { amount: formatMoneyAmount(funds.balance) })
}

/** 一次买到多久：「永久」或「30 天」。 */
export function durationLabel(durationDays: number | null, t: Translate): string {
  return durationDays === null ? t(`${PREFIX}.duration.permanent`) : t(`${PREFIX}.duration.days`, { days: durationDays })
}

/** 有效期：永久、到某天为止、或已过期。 */
export function expiryLabel(expiresAt: string | null, active: boolean, locale: string, t: Translate): string {
  if (expiresAt === null) return t(`${PREFIX}.expiry.permanent`)
  const time = new Date(expiresAt)
  const date = Number.isFinite(time.getTime())
    ? new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: '2-digit' }).format(time)
    : '—'
  return active ? t(`${PREFIX}.expiry.until`, { date }) : t(`${PREFIX}.expiry.expired`, { date })
}
