/**
 * 后台通行证套餐表单：共用的上架规则（名称、标价、时长、永久、排序）加上分级（TEEN / ADULT）。
 */
import { planActionOf, type PassPlanOffer } from '../../app/features/content-pass/model/contentPass'
import {
  emptyPassPlanForm,
  passPlanDraftOf,
  passPlanFormOf,
  passPlanFormProblem,
  type PassPlanForm
} from '../../app/features/content-pass/model/planForm'

function form(overrides: Partial<PassPlanForm> = {}): PassPlanForm {
  return { ...emptyPassPlanForm(), name: '会员月卡', pricePoints: '500', ...overrides }
}

describe('content pass plan form', () => {
  it('checks the shared listing rules in order and allows permanent plans', () => {
    expect(passPlanFormProblem(form())).toBeNull()
    expect(passPlanFormProblem(form({ name: ' ' }))).toBe('name')
    expect(passPlanFormProblem(form({ description: '介'.repeat(201) }))).toBe('description')
    expect(passPlanFormProblem(form({ pricePoints: '', priceAmount: '' }))).toBe('priceRequired')
    // 通行证仅支持积分定价：即使有残留余额价，未填积分价仍不放行
    expect(passPlanFormProblem(form({ pricePoints: '', priceAmount: '60.00' }))).toBe('priceRequired')
    expect(passPlanFormProblem(form({ pricePoints: '0' }))).toBe('pricePoints')
    expect(passPlanFormProblem(form({ durationDays: '3651' }))).toBe('duration')
    expect(passPlanFormProblem(form({ permanent: true, durationDays: '' }))).toBeNull()
    expect(passPlanFormProblem(form({ sortOrder: '10000' }))).toBe('sortOrder')
  })

  it('turns the form into a points-only draft preserving custom name, rating and duration', () => {
    const draft = passPlanDraftOf(form({ name: ' 全年龄会员年卡 ', rating: 'TEEN', durationDays: '365', priceAmount: ' 60 ', permanent: false, listed: true }))
    expect(draft).toEqual({
      name: '全年龄会员年卡', description: null, rating: 'TEEN', pricePoints: 500, priceAmount: null, durationDays: 365,
      listed: true, sortOrder: 0
    })

    const filled = passPlanFormOf({ ...draft, priceAmount: '60.00' })
    expect(filled).toMatchObject({ name: '全年龄会员年卡', rating: 'TEEN', pricePoints: '500', priceAmount: '', permanent: false })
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
