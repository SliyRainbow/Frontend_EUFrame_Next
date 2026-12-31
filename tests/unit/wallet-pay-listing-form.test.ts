/**
 * 共享上架表单模型（listingForm）：仅允许积分定价（必填 1..MAX_PRICE_POINTS 的整数 pricePoints）。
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
  it('enforces points-only validation, draft output and form restoration', () => {
    expect(listingTermsProblem(form({ pricePoints: '' }))).toBe('priceRequired')
    expect(listingTermsProblem(form({ pricePoints: '0' }))).toBe('pricePoints')
    expect(listingTermsProblem(form({ pricePoints: '1.5' }))).toBe('pricePoints')
    expect(listingTermsProblem(form({ pricePoints: '10000001' }))).toBe('pricePoints')
    expect(listingTermsProblem(form({ pricePoints: '500' }))).toBeNull()

    const draft = listingDraftOf(form({ pricePoints: ' 500 ' }))
    expect(draft).toMatchObject({ pricePoints: 500, durationDays: 30, listed: false, sortOrder: 0 })

    const restored = listingFormOf({
      name: '商品', description: null, pricePoints: 500, durationDays: 30, listed: true, sortOrder: 1
    })
    expect(restored).toMatchObject({ pricePoints: '500', durationDays: '30', permanent: false, listed: true, sortOrder: '1' })
    expect(listingTermsProblem(restored)).toBeNull()

    const emptyRestored = listingFormOf({
      name: '商品', description: null, pricePoints: null, durationDays: null, listed: false, sortOrder: 0
    })
    expect(emptyRestored).toMatchObject({ pricePoints: '', permanent: true, durationDays: '30' })
    expect(listingTermsProblem(emptyRestored)).toBe('priceRequired')
  })
})
