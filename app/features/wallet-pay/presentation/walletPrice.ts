import { formatBusinessDate } from '../../../utils/dateTime'
import type { WalletFunds, WalletPaymentMethod, WalletPriced } from '../model/walletPrice'

type Translate = (key: string, params?: Record<string, unknown>) => string

const PREFIX = 'systemShop'

/** 积分价：「500 积分」。 */
export function priceLabel(priced: WalletPriced, _method: WalletPaymentMethod, t: Translate): string {
  return t(`${PREFIX}.price.points`, { points: priced.pricePoints ?? 0 })
}

/** 货架上的标价：「500 积分」。 */
export function priceSummary(priced: WalletPriced, t: Translate): string {
  return priced.pricePoints !== null ? priceLabel(priced, 'POINTS', t) : ''
}

/** 钱包里还有多少：「现有 300 积分」。 */
export function fundsLabel(funds: WalletFunds, _method: WalletPaymentMethod, t: Translate): string {
  return t(`${PREFIX}.funds.points`, { points: funds.points })
}

/** 一次买到多久：「永久」或「30 天」。 */
export function durationLabel(durationDays: number | null, t: Translate): string {
  return durationDays === null ? t(`${PREFIX}.duration.permanent`) : t(`${PREFIX}.duration.days`, { days: durationDays })
}

/** 有效期：永久、到某天为止、或已过期。 */
export function expiryLabel(expiresAt: string | null, active: boolean, locale: string, t: Translate): string {
  if (expiresAt === null) return t(`${PREFIX}.expiry.permanent`)
  const date = formatBusinessDate(expiresAt, locale)
  return active ? t(`${PREFIX}.expiry.until`, { date }) : t(`${PREFIX}.expiry.expired`, { date })
}
