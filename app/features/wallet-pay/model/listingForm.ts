/**
 * 系统商城后台上架表单的共用部分（装扮、内容通行证套餐）：名称、简介、积分标价、时长、上下架与排序。
 * 输入框里的字符串 ↔ 提交给后端的草稿，以及提交前的校验。
 *
 * <p>规则与后端领域校验同口径（名称 40 字、简介 200 字、积分价 1–10,000,000、时长 1–3650 天、排序 0–9999）。
 * 前端早一步拦下是为了就地提示，最终以后端为准。</p>
 */
import type { WalletPriced } from './walletPrice'

export const NAME_MAX_LENGTH = 40
export const DESCRIPTION_MAX_LENGTH = 200
export const MAX_PRICE_POINTS = 10_000_000
export const MAX_DURATION_DAYS = 3650
export const MAX_SORT_ORDER = 9999

/** 表单的值：数字都是输入框里的字符串，空串表示没填。 */
export interface ListingForm {
  name: string
  description: string
  pricePoints: string
  permanent: boolean
  durationDays: string
  listed: boolean
  sortOrder: string
}

/** 提交给后端的那几项。 */
export interface ListingDraft extends WalletPriced {
  name: string
  description: string | null
  durationDays: number | null
  listed: boolean
  sortOrder: number
}

export type ListingIdentityProblem = 'name' | 'description'
export type ListingTermsProblem = 'priceRequired' | 'pricePoints' | 'duration' | 'sortOrder'

/** 已经上架过的东西：编辑时据此填回表单。 */
export type Listed = WalletPriced & {
  name: string
  description: string | null
  durationDays: number | null
  listed: boolean
  sortOrder: number
}

const WHOLE_NUMBER = /^\d+$/

export function emptyListingForm(): ListingForm {
  return {
    name: '',
    description: '',
    pricePoints: '',
    permanent: false,
    durationDays: '30',
    listed: false,
    sortOrder: '0'
  }
}

export function listingFormOf(listed: Listed): ListingForm {
  return {
    name: listed.name,
    description: listed.description ?? '',
    pricePoints: listed.pricePoints === null ? '' : String(listed.pricePoints),
    permanent: listed.durationDays === null,
    durationDays: listed.durationDays === null ? '30' : String(listed.durationDays),
    listed: listed.listed,
    sortOrder: String(listed.sortOrder)
  }
}

/** 名称与简介：先于各自的外观字段校验。 */
export function listingIdentityProblem(form: ListingForm): ListingIdentityProblem | null {
  const name = form.name.trim()
  if (!name || name.length > NAME_MAX_LENGTH) return 'name'
  if (form.description.trim().length > DESCRIPTION_MAX_LENGTH) return 'description'
  return null
}

/** 标价、时长与排序：最后校验。 */
export function listingTermsProblem(form: ListingForm): ListingTermsProblem | null {
  const points = form.pricePoints.trim()
  if (!points) return 'priceRequired'
  if (!inRange(points, 1, MAX_PRICE_POINTS)) return 'pricePoints'
  if (!form.permanent && !inRange(form.durationDays.trim(), 1, MAX_DURATION_DAYS)) return 'duration'
  if (!inRange(form.sortOrder.trim(), 0, MAX_SORT_ORDER)) return 'sortOrder'
  return null
}

/** 合规的表单 → 草稿里共用的那几项。 */
export function listingDraftOf(form: ListingForm): ListingDraft {
  const points = form.pricePoints.trim()
  return {
    name: form.name.trim(),
    description: form.description.trim() || null,
    pricePoints: points ? Number(points) : null,
    durationDays: form.permanent ? null : Number(form.durationDays.trim()),
    listed: form.listed,
    sortOrder: Number(form.sortOrder.trim())
  }
}

function inRange(value: string, min: number, max: number): boolean {
  if (!WHOLE_NUMBER.test(value)) return false
  const number = Number(value)
  return number >= min && number <= max
}
