/**
 * 运费设置、满减与限时折扣的前端规则。
 *
 * 钉住：与后端同口径（ShippingPolicy / SpendDiscount / ProductDiscount 的构造校验）——金额至多两位小数且在范围内、
 * 门槛留空即不设；满减 1–5 档、减的少于门槛、同一门槛一档、门槛越高减得越多、结束晚于开始且在将来；
 * 折扣按「几折」输入（1–9.9 折、至多一位小数）换成 0.10–0.99 的折扣率，最长 31 天；活动期是 [开始, 结束)。
 */
import {
  productDiscountProblem,
  promotionStatus,
  rateFromTenths,
  shippingPolicyFromForm,
  shippingPolicyProblem,
  shippingPolicyToForm,
  spendDiscountProblem,
  tenthsFromRate,
  type ShippingPolicyForm,
  type SpendDiscount
} from '../../app/features/commerce/model/promotion'

const NOW = new Date('2026-10-20T08:00:00Z')

function shippingForm(overrides: Partial<ShippingPolicyForm> = {}): ShippingPolicyForm {
  return { feeAmount: '8', feePoints: '80', freeOverAmount: '99', freeOverPoints: '', ...overrides }
}

function campaign(tiers: [string, string][], startsAt: string | null = null, endsAt: string | null = null): SpendDiscount {
  return { tiers: tiers.map(([threshold, discount]) => ({ threshold, discount })), startsAt, endsAt }
}

describe('shipping policy', () => {
  it('accepts fees within range and an empty threshold as none', () => {
    expect(shippingPolicyProblem(shippingForm())).toBeNull()
    expect(shippingPolicyFromForm(shippingForm({ feeAmount: ' 8.5 ' }))).toEqual({
      feeAmount: '8.5', feePoints: 80, freeOverAmount: '99', freeOverPoints: null
    })
    // 都填 0 就是包邮
    expect(shippingPolicyFromForm(shippingForm({ feeAmount: '0', feePoints: '0' }))).toMatchObject({ feeAmount: '0', feePoints: 0 })
  })

  it('names the first field that is out of range, the way the server would refuse it', () => {
    expect(shippingPolicyProblem(shippingForm({ feeAmount: '1000' }))).toBe('feeAmount')
    expect(shippingPolicyProblem(shippingForm({ feeAmount: '8.001' }))).toBe('feeAmount')
    expect(shippingPolicyProblem(shippingForm({ feeAmount: '-1' }))).toBe('feeAmount')
    expect(shippingPolicyProblem(shippingForm({ feePoints: '1.5' }))).toBe('feePoints')
    expect(shippingPolicyProblem(shippingForm({ feePoints: '1000001' }))).toBe('feePoints')
    // 门槛要么不设，要么大于 0
    expect(shippingPolicyProblem(shippingForm({ freeOverAmount: '0' }))).toBe('freeOverAmount')
    expect(shippingPolicyProblem(shippingForm({ freeOverPoints: '0' }))).toBe('freeOverPoints')
  })

  it('fills the form from the saved policy and back without losing anything', () => {
    const policy = { feeAmount: '8.00', feePoints: 80, freeOverAmount: null, freeOverPoints: 1000 }
    expect(shippingPolicyFromForm(shippingPolicyToForm(policy))).toEqual(policy)
  })
})

describe('promotion status', () => {
  it('runs from the start until just before the end, open ends meaning no limit', () => {
    expect(promotionStatus('2026-10-20T09:00:00Z', null, NOW)).toBe('upcoming')
    expect(promotionStatus('2026-10-20T08:00:00Z', '2026-10-21T08:00:00Z', NOW)).toBe('running')
    expect(promotionStatus(null, '2026-10-20T08:00:00Z', NOW)).toBe('ended')
    expect(promotionStatus(null, null, NOW)).toBe('running')
  })
})

describe('spend discount', () => {
  it('accepts increasing tiers in any order', () => {
    expect(spendDiscountProblem(campaign([['200', '30'], ['100', '10']]), NOW)).toBeNull()
  })

  it('refuses tiers the server would refuse, naming why', () => {
    expect(spendDiscountProblem(campaign([]), NOW)).toBe('tiers')
    const six = Array.from({ length: 6 }, (_, index) => [String((index + 1) * 100), String(index + 1)] as [string, string])
    expect(spendDiscountProblem(campaign(six), NOW)).toBe('tiers')
    expect(spendDiscountProblem(campaign([['0', '1']]), NOW)).toBe('threshold')
    expect(spendDiscountProblem(campaign([['100', '0']]), NOW)).toBe('discount')
    expect(spendDiscountProblem(campaign([['100', '9.999']]), NOW)).toBe('discount')
    expect(spendDiscountProblem(campaign([['100', '100']]), NOW)).toBe('discountTooLarge')
    expect(spendDiscountProblem(campaign([['100', '10'], ['100.00', '20']]), NOW)).toBe('duplicateThreshold')
    // 买得多反而减得少，买家会以为算错了
    expect(spendDiscountProblem(campaign([['100', '20'], ['200', '20']]), NOW)).toBe('notIncreasing')
  })

  it('needs the end after the start and in the future', () => {
    expect(spendDiscountProblem(campaign([['100', '10']], '2026-10-21T00:00:00Z', '2026-10-21T00:00:00Z'), NOW)).toBe('window')
    expect(spendDiscountProblem(campaign([['100', '10']], null, '2026-10-20T08:00:00Z'), NOW)).toBe('alreadyOver')
    expect(spendDiscountProblem(campaign([['100', '10']], '2026-10-01T00:00:00Z', null), NOW)).toBeNull()
  })
})

describe('flash sale', () => {
  it('turns tenths into the rate the server stores and back', () => {
    expect(rateFromTenths('8.5')).toBe('0.85')
    expect(rateFromTenths('8')).toBe('0.80')
    expect(rateFromTenths(' 1 ')).toBe('0.10')
    expect(rateFromTenths('9.9')).toBe('0.99')
    // 0.5 折、不打折、两位小数都不是可设的折扣
    for (const input of ['0.5', '10', '8.55', '', 'abc']) expect(rateFromTenths(input)).toBeNull()

    expect(tenthsFromRate('0.85')).toBe('8.5')
    expect(tenthsFromRate('0.80')).toBe('8')
    expect(tenthsFromRate('0.8')).toBe('8')
    expect(tenthsFromRate('0.1')).toBe('1')
  })

  it('checks the rate, the window, the length and that it is not already over', () => {
    const form = (tenths: string, startsAt: string | null, endsAt: string | null) => ({ name: '', tenths, startsAt, endsAt })
    expect(productDiscountProblem(form('8.5', '2026-10-20T08:00:00Z', '2026-10-27T08:00:00Z'), NOW)).toBeNull()
    expect(productDiscountProblem(form('10', '2026-10-20T08:00:00Z', '2026-10-27T08:00:00Z'), NOW)).toBe('rate')
    expect(productDiscountProblem(form('8', null, '2026-10-27T08:00:00Z'), NOW)).toBe('window')
    expect(productDiscountProblem(form('8', '2026-10-27T08:00:00Z', '2026-10-27T08:00:00Z'), NOW)).toBe('window')
    // 恰好 31 天可以，多一秒不行
    expect(productDiscountProblem(form('8', '2026-10-20T08:00:00Z', '2026-11-20T08:00:00Z'), NOW)).toBeNull()
    expect(productDiscountProblem(form('8', '2026-10-20T08:00:00Z', '2026-11-20T08:00:01Z'), NOW)).toBe('tooLong')
    expect(productDiscountProblem(form('8', '2026-10-19T08:00:00Z', '2026-10-20T08:00:00Z'), NOW)).toBe('alreadyOver')
    expect(productDiscountProblem({ ...form('5', '2020-01-01T00:00:00Z', null), name: '消费立减' }, NOW)).toBeNull()
    expect(productDiscountProblem({ ...form('5', 'invalid', null), name: '消费立减' }, NOW)).toBe('window')
    expect(productDiscountProblem({ ...form('5', '2020-01-01T00:00:00Z', null), name: '名'.repeat(61) }, NOW)).toBe('name')
  })
})
