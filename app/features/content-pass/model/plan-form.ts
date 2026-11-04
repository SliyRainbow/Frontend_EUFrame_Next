/**
 * 后台通行证套餐表单：上架表单的共用部分（名称、标价、时长……，见 system-shop/model/listing-form）加上分级。
 */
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
  return { ...emptyListingForm(), rating: 'ADULT' }
}

export function passPlanFormOf(plan: Listed & { rating: PassRating }): PassPlanForm {
  return { ...listingFormOf(plan), rating: plan.rating }
}

/** 第一处不合规的地方；都合规为 null。 */
export function passPlanFormProblem(form: PassPlanForm): PassPlanFormProblem | null {
  return listingIdentityProblem(form) ?? listingTermsProblem(form)
}

export function passPlanDraftOf(form: PassPlanForm): PassPlanDraft {
  return { ...listingDraftOf(form), rating: form.rating }
}
