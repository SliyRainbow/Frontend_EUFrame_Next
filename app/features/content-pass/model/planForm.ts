/** 通行证套餐表单：支持 TEEN（全年龄会员）与 ADULT（成人与会员）分级，支持 1–3650 天自定义时长或永久套餐。 */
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
} from '../../wallet-pay/model/listingForm'
import type { PassRating } from './contentPass'

export interface PassPlanForm extends ListingForm {
  rating: PassRating
}

export interface PassPlanDraft extends ListingDraft {
  rating: PassRating
}

export type PassPlanFormProblem = ListingIdentityProblem | ListingTermsProblem

export function emptyPassPlanForm(): PassPlanForm {
  return { ...emptyListingForm(), name: '高级通行证', durationDays: '30', rating: 'ADULT' }
}

export function passPlanFormOf(plan: Listed & { rating: PassRating }): PassPlanForm {
  return { ...listingFormOf(plan, { pointsOnly: true }), rating: plan.rating }
}

/** 第一处不合规的地方；都合规为 null。 */
export function passPlanFormProblem(form: PassPlanForm): PassPlanFormProblem | null {
  return listingIdentityProblem(form) ?? listingTermsProblem(form, { pointsOnly: true })
}

export function passPlanDraftOf(form: PassPlanForm): PassPlanDraft {
  return { ...listingDraftOf(form, { pointsOnly: true }), rating: form.rating }
}
