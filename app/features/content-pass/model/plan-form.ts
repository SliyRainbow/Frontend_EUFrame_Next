/** 高级通行证套餐表单，支持30天与15天两种时长，统一授予 ADULT 访问权限。 */
import {
  emptyListingForm,
  listingDraftOf,
  listingFormOf,
  listingIdentityProblem,
  listingTermsProblem,
  type ListingDraft,
  type ListingForm,
  type ListingIdentityProblem,
  type ListingTermsProblem,
  type Listed
} from '../../system-shop/model/listing-form'
import type { PassRating } from './content-pass'

export interface PassPlanForm extends ListingForm {
  rating: PassRating
}

export interface PassPlanDraft extends ListingDraft {
  rating: PassRating
}

export type PassPlanFormProblem = ListingIdentityProblem | ListingTermsProblem

export function emptyPassPlanForm(): PassPlanForm {
  return { ...emptyListingForm(), name: '高级通行证', rating: 'ADULT' }
}

export function passPlanFormOf(plan: Listed & { rating: PassRating }): PassPlanForm {
  return { ...listingFormOf(plan), rating: plan.rating }
}

/** 第一处不合规的地方；都合规为 null。 */
export function passPlanFormProblem(form: PassPlanForm): PassPlanFormProblem | null {
  if (form.permanent || !['15', '30'].includes(form.durationDays)) return 'duration'
  return listingIdentityProblem(form) ?? listingTermsProblem(form)
}

export function passPlanDraftOf(form: PassPlanForm): PassPlanDraft {
  return { ...listingDraftOf(form), rating: 'ADULT', name: form.durationDays === '15' ? '临时高级通行证' : '高级通行证' }
}
