import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import StorefrontDiscovery from '../../../app/components/commerce/StorefrontDiscovery.vue'
import type { StorefrontProduct } from '../../../app/features/commerce/model/storefront'

const global = { stubs: { NuxtLink: { props: ['to'], template: '<a :href="typeof to === \'string\' ? to : to.path + \'?category=\' + to.query.category"><slot /></a>' } } }
const product: StorefrontProduct = { id: '111', title: '溯光钥匙扣', coverUrl: null, videoUrl: null, minPriceAmount: null, minPricePoints: 499,
  categoryId: '10', merchantId: '1', merchantName: '测试店', merchantAvatarUrl: null, subtitle: null, description: null,
  imageUrls: [], attributes: [], listedAt: null, originalAmount: null, originalPoints: 998, soldOut: false, skus: [],
  skuCount: 1, productDiscount: { name: '消费立减', rate: '0.50', endsAt: null } }
const empty = { arrivals: [], promotions: [], departments: [] }

beforeEach(() => { resetNuxtImportMocks() })

it('shows named offers and switches the arrival product without inventing prices', async () => {
  const data = { arrivals: [product, { ...product, id: '112', title: '挂件', minPricePoints: 1500 }], promotions: [product],
    departments: [{ category: { id: '10', slug: 'accessories', displayName: '饰品/挂件', parentId: null, description: null }, products: [product] }] }
  const wrapper = mount(StorefrontDiscovery, { props: { data }, global })
  await flushPromises()
  expect(wrapper.get('[data-testid="storefront-promotion-product"]').attributes('href')).toBe('/market/111')
  expect(wrapper.get('[data-testid="storefront-promotion-discount"]').text()).toBe('5 折')
  expect(wrapper.get('[data-testid="storefront-promotion-price"] [data-price-amount="points"]').text()).toBe('499')
  expect(wrapper.get('[data-testid="storefront-promotion-original"] [data-price-amount="points"]').text()).toBe('998')
  expect(wrapper.get('[data-testid="storefront-feature-link"]').text()).toBe('溯光钥匙扣')
  await wrapper.get('[data-testid="storefront-feature-next"]').trigger('click')
  expect(wrapper.get('[data-testid="storefront-feature-link"]').attributes('href')).toBe('/market/112')
  expect(wrapper.get('[data-testid="storefront-feature"] [data-price-amount="points"]').text()).toBe('1500')
  expect(wrapper.get('[data-testid="storefront-department-link"]').attributes('href')).toBe('/market?category=10')
})

it('shows the centered sold-out emblem instead of the discount badge when a promoted item sells out', async () => {
  const soldOutOffer = { ...product, id: '119', soldOut: true }
  const wrapper = mount(StorefrontDiscovery, { props: { data: { ...empty, promotions: [soldOutOffer] } }, global })
  await flushPromises()
  const card = wrapper.get('[data-testid="storefront-promotion-product"]')
  expect(card.classes()).toContain('storefront-promotion--sold-out')
  expect(card.get('[data-testid="storefront-promotion-sold-out"]').text()).toContain('已售罄')
  expect(card.find('[data-testid="storefront-promotion-discount"]').exists()).toBe(false)
})

it('renders loading and empty data without owning a separate failure state', async () => {
  const wrapper = mount(StorefrontDiscovery, { props: { data: null }, global })
  expect(wrapper.find('[data-testid="storefront-discovery-skeleton"]').exists()).toBe(true)
  await wrapper.setProps({ data: empty })
  expect(wrapper.find('[data-testid="storefront-discovery"]').exists()).toBe(false)
  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
})

it('retains arrivals when no promotions exist and omits empty departments', async () => {
  const wrapper = mount(StorefrontDiscovery, { props: { data: { ...empty, arrivals: [product] } }, global })
  await flushPromises()
  expect(wrapper.find('[data-testid="storefront-feature"]').exists()).toBe(true)
  expect(wrapper.find('[data-testid="storefront-promotions"]').exists()).toBe(false)
  expect(wrapper.find('[data-testid="storefront-department"]').exists()).toBe(false)
  expect(wrapper.find('[data-testid="storefront-feature-next"]').exists()).toBe(false)
})

it('auto-rotates multiple arrivals, pauses while hovered, and supports arrow keys', async () => {
  vi.useFakeTimers()
  try {
    const data = {
      arrivals: [
        product,
        { ...product, id: '112', title: '挂件', minPricePoints: 1500 },
        { ...product, id: '113', title: '立牌', minPricePoints: 2000 }
      ],
      promotions: [],
      departments: []
    }
    const wrapper = mount(StorefrontDiscovery, { props: { data }, global })
    await flushPromises()
    expect(wrapper.get('[data-testid="storefront-feature-link"]').text()).toBe('溯光钥匙扣')
    expect(wrapper.find('.carousel-progress[data-running="true"]').exists()).toBe(true)

    vi.advanceTimersByTime(6000)
    await flushPromises()
    expect(wrapper.get('[data-testid="storefront-feature-link"]').text()).toBe('挂件')

    await wrapper.get('[data-testid="storefront-feature"]').trigger('pointerenter', { pointerType: 'mouse' })
    expect(wrapper.find('.carousel-progress[data-running="false"]').exists()).toBe(true)
    vi.advanceTimersByTime(6000)
    await flushPromises()
    expect(wrapper.get('[data-testid="storefront-feature-link"]').text()).toBe('挂件')

    await wrapper.get('[data-testid="storefront-feature"]').trigger('pointerleave')
    await wrapper.get('[data-testid="storefront-feature"]').trigger('keydown', { key: 'ArrowRight' })
    expect(wrapper.get('[data-testid="storefront-feature-link"]').text()).toBe('立牌')

    wrapper.unmount()
  } finally {
    vi.useRealTimers()
  }
})

it('sanitizes cover URLs, falls back on image errors, and clears failed images when data changes', async () => {
  const brokenUrl = 'https://cdn.example.com/broken-arrival.png'
  const unsafeProduct: StorefrontProduct = { ...product, id: '121', title: '不安全封面', coverUrl: 'javascript:alert(1)' }
  const brokenProduct: StorefrontProduct = { ...product, id: '122', title: '破图商品', coverUrl: brokenUrl }
  const data = {
    arrivals: [brokenProduct],
    promotions: [],
    departments: [{
      category: { id: '10', slug: 'accessories', displayName: '饰品/挂件', parentId: null, description: null },
      products: [brokenProduct, unsafeProduct]
    }]
  }
  const wrapper = mount(StorefrontDiscovery, { props: { data }, global })
  await flushPromises()

  const featureImg = wrapper.find('[data-testid="storefront-feature"] img')
  expect(featureImg.exists()).toBe(true)
  expect(featureImg.attributes('src')).toBe(brokenUrl)

  const deptCards = wrapper.findAll('[data-testid="storefront-department-product"]')
  expect(deptCards[0]!.find('img').attributes('src')).toBe(brokenUrl)
  expect(deptCards[1]!.find('img').exists()).toBe(false)

  await featureImg.trigger('error')
  expect(wrapper.find('[data-testid="storefront-feature"] img').exists()).toBe(false)
  expect(wrapper.findAll('[data-testid="storefront-department-product"]')[0]!.find('img').exists()).toBe(false)

  await wrapper.setProps({ data: { ...data } })
  await flushPromises()
  expect(wrapper.find('[data-testid="storefront-feature"] img').attributes('src')).toBe(brokenUrl)
})
