/**
 * 商品页的店铺优惠。
 *
 * 钉住：运费按这件商品能用的付法写；满减只对收现金的商品显示，现金积分都收时写明「现金支付可享」；
 * 取不到就不显示这一块、也不弹全局提示（不是买家要处理的错误）。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import ShopOffersPanel from '../../../app/components/commerce/ShopOffersPanel.vue'
import { ApiError } from '../../../app/services/http'

const api = vi.hoisted(() => ({ fetchShopOffers: vi.fn() }))
vi.mock('../../../app/features/commerce/api/storefront', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../app/features/commerce/api/storefront')>()),
  ...api
}))

const OFFERS = {
  shipping: { feeAmount: '8.00', feePoints: 80, freeOverAmount: '99.00', freeOverPoints: null },
  spendDiscount: { tiers: [{ threshold: '100.00', discount: '10.00' }, { threshold: '200.00', discount: '30.00' }], startsAt: null, endsAt: null }
}

function mountPanel(accepts: { cash: boolean; points: boolean }) {
  return mount(ShopOffersPanel, { props: { merchantId: '41', accepts } })
}

describe('ShopOffersPanel', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    api.fetchShopOffers.mockReset().mockResolvedValue(OFFERS)
  })

  it('shows the shipping and the running spend-and-save of the shop', async () => {
    const wrapper = mountPanel({ cash: true, points: false })
    await flushPromises()

    expect(api.fetchShopOffers).toHaveBeenCalledWith('41', expect.anything())
    expect(wrapper.get('[data-testid="shop-offers-shipping"]').text()).toBe('运费 ¥8，满 ¥99 包邮')
    expect(wrapper.get('[data-testid="shop-offers-spend-discount"]').text()).toBe('满 100 减 10 · 满 200 减 30')
  })

  it('says the discount needs money when points are also taken, and leaves it out for a points-only product', async () => {
    const both = mountPanel({ cash: true, points: true })
    await flushPromises()
    expect(both.get('[data-testid="shop-offers-spend-discount"]').text()).toContain('现金支付可享')

    const pointsOnly = mountPanel({ cash: false, points: true })
    await flushPromises()
    expect(pointsOnly.get('[data-testid="shop-offers-shipping"]').text()).toBe('运费 80 积分')
    expect(pointsOnly.find('[data-testid="shop-offers-spend-discount"]').exists()).toBe(false)
  })

  it('quietly shows nothing when the offers cannot be loaded', async () => {
    const failure = new ApiError(503, '服务暂不可用')
    api.fetchShopOffers.mockRejectedValue(failure)
    const wrapper = mountPanel({ cash: true, points: false })
    await flushPromises()

    expect(wrapper.find('[data-testid="shop-offers"]').exists()).toBe(false)
    expect(failure.silent).toBe(true)
  })
})
