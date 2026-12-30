/**
 * 共享上架表单模型（listingForm）：默认保留积分/余额双币种能力，供商城等支持余额定价的场景复用；
 * 传入 pointsOnly: true 时严格仅允许积分定价（必填 pricePoints、剥离 priceAmount）。
 */
import {
  emptyListingForm,
  listingDraftOf,
  listingFormOf,
  listingTermsProblem,
  type ListingForm
} from '../../app/features/wallet-pay/model/listingForm'

function form(overrides: Partial<ListingForm> = {}): ListingForm {
  return { ...emptyListingForm(), name: '商品', ...overrides }
}

describe('wallet-pay listingForm', () => {
  it('preserves dual-currency and balance-only validation and draft output by default', () => {
    expect(listingTermsProblem(form({ pricePoints: '', priceAmount: '' }))).toBe('priceRequired')
    expect(listingTermsProblem(form({ pricePoints: '', priceAmount: '0' }))).toBe('priceAmount')
    expect(listingTermsProblem(form({ pricePoints: '', priceAmount: '6.005' }))).toBe('priceAmount')
    expect(listingTermsProblem(form({ pricePoints: '', priceAmount: '100000.01' }))).toBe('priceAmount')
    expect(listingTermsProblem(form({ pricePoints: '', priceAmount: '100000' }))).toBeNull()

    const draft = listingDraftOf(form({ pricePoints: '500', priceAmount: ' 6.00 ' }))
    expect(draft).toMatchObject({ pricePoints: 500, priceAmount: '6.00' })

    const restored = listingFormOf({
      name: '商品', description: null, pricePoints: null, priceAmount: '6.00', durationDays: 30, listed: true, sortOrder: 1
    })
    expect(restored).toMatchObject({ pricePoints: '', priceAmount: '6.00' })
    expect(listingTermsProblem(restored)).toBeNull()
  })

  it('enforces points-only validation and nulls priceAmount when pointsOnly is true', () => {
    expect(listingTermsProblem(form({ pricePoints: '', priceAmount: '6.00' }), { pointsOnly: true })).toBe('priceRequired')
    expect(listingTermsProblem(form({ pricePoints: '0', priceAmount: '6.00' }), { pointsOnly: true })).toBe('pricePoints')
    expect(listingTermsProblem(form({ pricePoints: '500', priceAmount: 'invalid' }), { pointsOnly: true })).toBeNull()

    const draft = listingDraftOf(form({ pricePoints: '500', priceAmount: '6.00' }), { pointsOnly: true })
    expect(draft).toMatchObject({ pricePoints: 500, priceAmount: null })

    const restored = listingFormOf({
      name: '商品', description: null, pricePoints: 500, priceAmount: '6.00', durationDays: 30, listed: true, sortOrder: 1
    }, { pointsOnly: true })
    expect(restored).toMatchObject({ pricePoints: '500', priceAmount: '' })
  })
})
