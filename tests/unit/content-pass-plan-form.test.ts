/**
 * 后台通行证套餐表单：共用的上架规则（名称、标价、时长、排序）加上分级；草稿去掉首尾空白、永久的时长为 null。
 * 套餐卡片按买下的结果写按钮。
 */
import { planActionOf, type PassPlanOffer } from '../../app/features/content-pass/model/content-pass'
import {
  emptyPassPlanForm,
  passPlanDraftOf,
  passPlanFormOf,
  passPlanFormProblem,
  type PassPlanForm
} from '../../app/features/content-pass/model/plan-form'

function form(overrides: Partial<PassPlanForm> = {}): PassPlanForm {
  return { ...emptyPassPlanForm(), name: '成人月卡', pricePoints: '500', ...overrides }
}

describe('content pass plan form', () => {
  it('checks the shared listing rules in order', () => {
    expect(passPlanFormProblem(form())).toBeNull()
    expect(passPlanFormProblem(form({ name: ' ' }))).toBe('name')
    expect(passPlanFormProblem(form({ description: '介'.repeat(201) }))).toBe('description')
    expect(passPlanFormProblem(form({ pricePoints: '', priceAmount: '' }))).toBe('priceRequired')
    expect(passPlanFormProblem(form({ pricePoints: '', priceAmount: '6.005' }))).toBe('priceAmount')
    expect(passPlanFormProblem(form({ durationDays: '3651' }))).toBe('duration')
    expect(passPlanFormProblem(form({ permanent: true, durationDays: '' }))).toBe('duration')
    expect(passPlanFormProblem(form({ sortOrder: '10000' }))).toBe('sortOrder')
  })

  it('turns the form into a draft and back', () => {
    const draft = passPlanDraftOf(form({ name: ' 成人年卡 ', rating: 'ADULT', durationDays: '15', priceAmount: ' 60 ', permanent: false, listed: true }))
    expect(draft).toEqual({
      name: '临时高级通行证', description: null, rating: 'ADULT', pricePoints: 500, priceAmount: '60', durationDays: 15,
      listed: true, sortOrder: 0
    })

    const filled = passPlanFormOf({ ...draft, priceAmount: '60.00' })
    expect(filled).toMatchObject({ name: '临时高级通行证', rating: 'ADULT', pricePoints: '500', priceAmount: '60.00', permanent: false })
    expect(passPlanFormProblem(filled)).toBeNull()
    expect(emptyPassPlanForm().rating).toBe('ADULT')
  })

  it('names the card action after what buying would do', () => {
    const offer = (change: PassPlanOffer['change']): PassPlanOffer => ({
      id: '1', name: '月卡', description: null, rating: 'ADULT', durationDays: 30, pricePoints: 500, priceAmount: null,
      ageAttestationRequired: true, change, resultingExpiresAt: null, shortensCurrent: false,
      unavailableReason: change ? null : 'HIGHER_RATING_HELD'
    })
    expect(planActionOf(offer('GRANT'))).toBe('buy')
    expect(planActionOf(offer('EXTEND'))).toBe('renew')
    expect(planActionOf(offer('UPGRADE'))).toBe('upgrade')
    expect(planActionOf(offer(null))).toBe('unavailable')
  })
})
