/**
 * 系统商城后台上架表单的共用部分（装扮、内容通行证套餐）：名称、简介、标价、时长、上下架与排序。
 * 输入框里的字符串 ↔ 提交给后端的草稿，以及提交前的校验。
 *
 * <p>规则与后端领域校验同口径（名称 40 字、简介 200 字、积分价 1–10,000,000、余额价最多两位小数且不超过
 * 100,000 元、时长 1–3650 天、排序 0–9999）。前端早一步拦下是为了就地提示，最终以后端为准。</p>
 */
import { compareAmounts } from '../../../utils/amount'
import type { WalletPriced } from './walletPrice'

export const NAME_MAX_LENGTH = 40
export const DESCRIPTION_MAX_LENGTH = 200
export const MAX_PRICE_POINTS = 10_000_000
export const MAX_PRICE_AMOUNT = '100000.00'
export const MAX_DURATION_DAYS = 3650
export const MAX_SORT_ORDER = 9999

/** 表单的值：数字都是输入框里的字符串，空串表示没填。 */
export interface ListingForm {
  name: string
  description: string
  pricePoints: string
  priceAmount: string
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
export type ListingTermsProblem = 'priceRequired' | 'pricePoints' | 'priceAmount' | 'duration' | 'sortOrder'

export interface ListingPricingOptions {
  /** 仅允许积分定价（内容通行证、装扮等系统商城）：要求填写积分价，且不提交余额价。 */
  pointsOnly?: boolean
}

/** 已经上架过的东西：编辑时据此填回表单。 */
export type Listed = WalletPriced & {
  name: string
  description: string | null
  durationDays: number | null
  listed: boolean
  sortOrder: number
}

const WHOLE_NUMBER = /^\d+$/
const MONEY = /^\d+(?:\.\d{1,2})?$/

export function emptyListingForm(): ListingForm {
  return {
    name: '',
    description: '',
    pricePoints: '',
    priceAmount: '',
    permanent: false,
    durationDays: '30',
    listed: false,
    sortOrder: '0'
  }
}

export function listingFormOf(listed: Listed, options: ListingPricingOptions = {}): ListingForm {
  return {
    name: listed.name,
    description: listed.description ?? '',
    pricePoints: listed.pricePoints === null ? '' : String(listed.pricePoints),
    priceAmount: options.pointsOnly ? '' : (listed.priceAmount ?? ''),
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
export function listingTermsProblem(form: ListingForm, options: ListingPricingOptions = {}): ListingTermsProblem | null {
  const points = form.pricePoints.trim()
  if (options.pointsOnly) {
    if (!points) return 'priceRequired'
    if (!inRange(points, 1, MAX_PRICE_POINTS)) return 'pricePoints'
  } else {
    const amount = form.priceAmount.trim()
    if (!points && !amount) return 'priceRequired'
    if (points && !inRange(points, 1, MAX_PRICE_POINTS)) return 'pricePoints'
    if (amount) {
      if (!MONEY.test(amount)) return 'priceAmount'
      const positive = compareAmounts(amount, '0')
      const capped = compareAmounts(amount, MAX_PRICE_AMOUNT)
      if (positive === null || positive <= 0 || capped === null || capped > 0) return 'priceAmount'
    }
  }
  if (!form.permanent && !inRange(form.durationDays.trim(), 1, MAX_DURATION_DAYS)) return 'duration'
  if (!inRange(form.sortOrder.trim(), 0, MAX_SORT_ORDER)) return 'sortOrder'
  return null
}

/** 合规的表单 → 草稿里共用的那几项。 */
export function listingDraftOf(form: ListingForm, options: ListingPricingOptions = {}): ListingDraft {
  const points = form.pricePoints.trim()
  const amount = options.pointsOnly ? '' : form.priceAmount.trim()
  return {
    name: form.name.trim(),
    description: form.description.trim() || null,
    pricePoints: points ? Number(points) : null,
    priceAmount: amount || null,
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
