import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import ProductPricingPanel from '../../../app/components/commerce/ProductPricingPanel.vue'
import type { ProductSku } from '../../../app/features/commerce/model/product'

const api = vi.hoisted(() => ({ fetchShopOffers: vi.fn() }))
vi.mock('../../../app/features/commerce/api/storefront', () => api)
const global = { stubs: { Teleport: true, UIcon: { props: ['name'], template: '<i :data-icon="name" />' } } }
const emptyOffers = { shipping: { feeAmount: '0', feePoints: 0, freeOverAmount: null, freeOverPoints: null }, spendDiscount: null }
const pointsSku: ProductSku = {
  id: '1', skuCode: null, displayName: '默认', imageUrl: null, priceAmount: null, pricePoints: 499,
  regularPriceAmount: null, regularPricePoints: 998,
  originalAmount: null, stockQuantity: 10, position: 0,
  active: true, acceptsMoney: false, acceptsPoints: true
}
const props = { productId: '100', merchantId: '2', sku: pointsSku, quantity: 1,
  discount: { name: '消费立减', rate: '0.50', endsAt: null as string | null } }

describe('ProductPricingPanel', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    api.fetchShopOffers.mockReset().mockResolvedValue(emptyOffers)
  })
  afterEach(() => { vi.useRealTimers() })

  it('shows exact points savings and a single shared offer detail with quantities', async () => {
    const wrapper = mount(ProductPricingPanel, { props, global })
    await flushPromises()
    expect(wrapper.get('[data-testid="market-detail-original-price"] .sr-only').text()).toBe('998 积分')
    expect(wrapper.get('[data-testid="product-discount-savings"]').text()).toContain('499')
    await wrapper.get('[data-testid="product-discount-summary"]').trigger('click')
    expect(wrapper.get('[data-testid="product-offers-dialog"]').text()).toContain('无需领取')
    expect(wrapper.get('[data-testid="product-discount-breakdown"]').text()).toContain('998')
    await wrapper.setProps({ quantity: 2 })
    expect(wrapper.get('[data-testid="product-discount-breakdown"]').text()).toContain('1996')
    expect(wrapper.get('[data-testid="product-discount-savings"]').text()).toContain('998')
    expect(api.fetchShopOffers).toHaveBeenCalledTimes(1)
    await wrapper.setProps({ productId: '101' })
    await nextTick()
    expect(wrapper.find('[data-testid="product-offers-dialog"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('does not advertise cash spend discounts for the selected points-only SKU', async () => {
    api.fetchShopOffers.mockResolvedValue({ ...emptyOffers,
      spendDiscount: { tiers: [{ threshold: '20', discount: '1' }], startsAt: null, endsAt: null } })
    const wrapper = mount(ProductPricingPanel, { props, global })
    await flushPromises()
    expect(wrapper.find('[data-testid="shop-offers-spend-discount"]').exists()).toBe(false)
    await wrapper.setProps({ sku: { ...pointsSku, priceAmount: '10', regularPriceAmount: '20', acceptsMoney: true } })
    expect(wrapper.get('[data-testid="shop-offers-spend-discount"]').text()).toContain('现金支付可享')
    await wrapper.get('[data-testid="shop-offers-spend-discount"]').trigger('click')
    expect(wrapper.get('[data-testid="shop-discount-rules"]').text()).toContain('最高一档')
    wrapper.unmount()
  })

  it('stops claiming an expired promotion is applied and resumes for a replacement', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    vi.setSystemTime(new Date('2026-11-20T00:00:00Z'))
    const wrapper = mount(ProductPricingPanel, { props: { ...props,
      discount: { ...props.discount, endsAt: '2026-11-20T00:00:02Z' } }, global })
    await flushPromises()
    expect(wrapper.get('[data-testid="product-discount-countdown"]').text()).toContain('00:00:02')
    await vi.advanceTimersByTimeAsync(2000)
    expect(wrapper.find('[data-testid="product-discount-summary"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="product-price-label"]').exists()).toBe(false)
    await wrapper.get('[data-testid="product-discount-refresh"]').trigger('click')
    expect(wrapper.emitted('refresh')).toHaveLength(1)
    await wrapper.setProps({ discount: { ...props.discount, endsAt: '2026-11-20T00:00:05Z' } })
    expect(wrapper.get('[data-testid="product-discount-countdown"]').text()).toContain('00:00:03')
    await wrapper.setProps({ discount: props.discount })
    expect(wrapper.get('[data-testid="product-discount-ongoing"]').text()).toBe('长期有效')
    expect(vi.getTimerCount()).toBe(0)
    wrapper.unmount()
  })

  it('does not let an obsolete failure remove the current shop offers', async () => {
    let rejectOld!: (error: Error) => void
    api.fetchShopOffers.mockReturnValueOnce(new Promise((_resolve, reject) => { rejectOld = reject }))
    const wrapper = mount(ProductPricingPanel, { props, global })
    await wrapper.setProps({ merchantId: '3' })
    await flushPromises()
    rejectOld(new Error('obsolete request'))
    await flushPromises()
    expect(wrapper.find('[data-testid="shop-offers-retry"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="shop-offers-shipping"]').text()).toContain('包邮')
    wrapper.unmount()
  })

  it('shows retry for failed shop offers while keeping product pricing available', async () => {
    api.fetchShopOffers.mockRejectedValueOnce(new Error('offline'))
    const wrapper = mount(ProductPricingPanel, { props, global })
    await flushPromises()
    expect(wrapper.find('[data-testid="product-discount-summary"]').exists()).toBe(true)
    await wrapper.get('[data-testid="shop-offers-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="shop-offers-retry"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="shop-offers-shipping"]').text()).toContain('包邮')
    wrapper.unmount()
  })
})
