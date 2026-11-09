import type { PassMethod, PassPlanOffer, PassRating, UnavailableReason } from '../model/content-pass'
import { planActionOf } from '../model/content-pass'

type Translate = (key: string, params?: Record<string, unknown>) => string

const PREFIX = 'contentPass'

/** 当前套餐的访问范围说明；旧类型仅用于读取既有记录。 */
export function ratingHint(rating: PassRating, t: Translate): string {
  return t(`${PREFIX}.ratings.${rating}.hint`)
}

/** 通行证是怎么来的：购买、管理员授予、老站会员。 */
export function methodLabel(method: PassMethod, t: Translate): string {
  return t(`${PREFIX}.methods.${method}`)
}

/** 套餐卡片的按钮：开通、续期、升级。不能买的没有按钮，写原因。 */
export function planActionLabel(offer: PassPlanOffer, t: Translate): string {
  return t(`${PREFIX}.actions.${planActionOf(offer)}`)
}

export function unavailableLabel(reason: UnavailableReason, t: Translate): string {
  return t(`${PREFIX}.unavailable.${reason}`)
}
