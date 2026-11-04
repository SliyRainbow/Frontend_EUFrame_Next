import type { PassMethod, PassPlanOffer, PassRating, UnavailableReason } from '../model/content-pass'
import { planActionOf } from '../model/content-pass'

type Translate = (key: string, params?: Record<string, unknown>) => string

const PREFIX = 'contentPass'

/** 分级名：青少年、成人指导、仅限成人。 */
export function ratingLabel(rating: PassRating, t: Translate): string {
  return t(`${PREFIX}.ratings.${rating}.label`)
}

/** 这一级放开到哪：「可浏览青少年及以下分级的作品」。 */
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
