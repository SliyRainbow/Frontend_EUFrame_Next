/**
 * 店面规格的购买边界：还能不能买、一次最多买几件。
 *
 * 钉住：库存为 null 是不限量（给软上限而不是无穷大）；售罄的上限仍是 1——
 * 售罄由 skuInStock 另行拦下，数量不会被夹成 0；库存再多也不超过后端的单次件数上限。
 * 商品页与确认订单弹窗共用这套规则。
 */
import {
  MAX_PURCHASE_QUANTITY,
  UNLIMITED_PURCHASE_CAP,
  purchaseLimit,
  skuInStock
} from '../../app/features/commerce/model/storefront'

describe('storefront purchase limits', () => {
  it('treats a missing stock figure as unlimited and zero as sold out', () => {
    expect(skuInStock({ stockQuantity: null })).toBe(true)
    expect(skuInStock({ stockQuantity: 2 })).toBe(true)
    expect(skuInStock({ stockQuantity: 0 })).toBe(false)
  })

  it('caps the quantity by stock, with a soft cap for unlimited variants and never below one', () => {
    expect(purchaseLimit({ stockQuantity: 3 })).toBe(3)
    expect(purchaseLimit({ stockQuantity: null })).toBe(UNLIMITED_PURCHASE_CAP)
    expect(purchaseLimit(null)).toBe(UNLIMITED_PURCHASE_CAP)
    expect(purchaseLimit({ stockQuantity: 0 })).toBe(1)
  })

  it('never lets one variant go past the per-checkout limit, however much is in stock', () => {
    // 同一规格一次最多 999 件：超过的结算后端会拒，步进器不该先放行
    expect(MAX_PURCHASE_QUANTITY).toBe(999)
    expect(purchaseLimit({ stockQuantity: 5000 })).toBe(MAX_PURCHASE_QUANTITY)
    expect(purchaseLimit({ stockQuantity: 999 })).toBe(999)
  })
})
