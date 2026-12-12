/**
 * 店面商品卡。
 *
 * 卡片上唯一有逻辑的地方是价格：起售价可能只有现金、只有积分、两者都有，或者
 * 一件商品的规格全停用后两者都没有。这四种情况在界面上必须各自说得清。
 */
import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import ProductCard from '../../../app/components/commerce/ProductCard.vue'
import type { StorefrontProduct } from '../../../app/features/commerce/model/storefront'

function product(overrides: Partial<StorefrontProduct> = {}): StorefrontProduct {
  return {
    id: '1',
    categoryId: '1',
    title: '亚克力立牌',
    subtitle: '限定款',
    description: null,
    coverUrl: null,
    videoUrl: null,
    imageUrls: [],
    attributes: [],
    originalPoints: null, originalAmount: null,
    skuCount: 1,
    listedAt: '2026-09-20T08:00:00Z',
    merchantId: '11',
    merchantName: '周边小铺', merchantAvatarUrl: null,
    minPriceAmount: '39.90',
    minPricePoints: null,
    soldOut: false,
    productDiscount: null,
    skus: [],
    ...overrides
  }
}

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

describe('ProductCard', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('links to the product detail page', () => {
    const wrapper = mount(ProductCard, { props: { data: product({ id: '42' }) }, global })
    expect(wrapper.get('a').attributes('href')).toBe('/market/42')
  })

  it('shows a cash-only price with a "from" qualifier for multiple variants', () => {
    const wrapper = mount(ProductCard, { props: { data: product({ skuCount: 2 }) }, global })
    const price = wrapper.get('[data-testid="product-card-price"]').text()

    expect(price).toContain('¥39.90')
    // 「起」不能省：卡片上的是起售价，多规格商品实际可能更贵
    expect(price).toContain('起')
    expect(price).not.toContain('积分')
  })

  it('shows a points-only price', () => {
    const wrapper = mount(ProductCard, {
      props: { data: product({ minPriceAmount: null, minPricePoints: 500 }) }, global
    })
    const price = wrapper.get('[data-testid="product-card-price"]').text()

    expect(price).toContain('500 积分')
    expect(price).not.toContain('¥')
  })

  it('joins both prices with 或, never as a sum', () => {
    const wrapper = mount(ProductCard, {
      props: { data: product({ minPriceAmount: '39.90', minPricePoints: 500 }) }, global
    })
    const price = wrapper.get('[data-testid="product-card-price"]').text()

    // 写成 "¥39.90 + 500 积分" 会让买家以为要同时付两样
    expect(price).toContain('或')
    expect(price).not.toContain('+')
  })

  it('says so plainly when a product has no sellable variant left', () => {
    const wrapper = mount(ProductCard, {
      props: { data: product({ minPriceAmount: null, minPricePoints: null }) }, global
    })
    expect(wrapper.get('[data-testid="product-card-price"]').text()).toContain('暂无报价')
  })

  it('marks sold-out products on the cover with an emblem and mutes the card state', () => {
    const wrapper = mount(ProductCard, {
      props: { data: product({ soldOut: true, productDiscount: { name: '消费立减', rate: '0.85', endsAt: null } }) },
      global
    })
    // 说清楚比让人点进去才发现好，且售罄时不再叠活动条以免误导可买
    const soldOut = wrapper.get('[data-testid="product-card-sold-out"]')
    expect(soldOut.text()).toContain('已售罄')
    expect(soldOut.find('[name="i-lucide-package-x"]').exists()).toBe(true)
    expect(wrapper.classes()).toContain('product-card--sold-out')
    expect(wrapper.find('[data-testid="product-card-product-discount"]').exists()).toBe(false)
  })

  it('falls back to a placeholder when there is no cover', () => {
    const withoutCover = mount(ProductCard, { props: { data: product() }, global })
    expect(withoutCover.find('[data-testid="product-card-cover-placeholder"]').exists()).toBe(true)

    const withCover = mount(ProductCard, {
      props: { data: product({ coverUrl: 'https://cdn.example.com/a.jpg' }) }, global
    })
    expect(withCover.find('[data-testid="product-card-cover"]').exists()).toBe(true)
  })

  it('names an unknown seller rather than leaving the row blank', () => {
    const wrapper = mount(ProductCard, { props: { data: product({ merchantName: null }) }, global })
    expect(wrapper.get('[data-testid="product-card-meta"]').text()).toContain('未知卖家')
  })

  it('shows a reference price without inventing a promotion from it', () => {
    const wrapper = mount(ProductCard, {
      props: { data: product({ minPriceAmount: '20.00', originalPoints: null, originalAmount: '40.00' }) }, global
    })

    expect(wrapper.get('[data-testid="product-card-original-price"]').text()).toContain('¥40.00')
    expect(wrapper.find('[data-testid="product-card-product-discount"]').exists()).toBe(false)
  })

  it('keeps the precise discount rate given by the active promotion', () => {
    const wrapper = mount(ProductCard, {
      props: { data: product({ minPriceAmount: '85.00', originalPoints: null, originalAmount: '100.00', productDiscount: { name: null, rate: '0.85', endsAt: null } }) }, global
    })

    // 8.5 折四舍五入成 9 折就是虚标，差的那半折正是买家在比的
    expect(wrapper.get('[data-testid="product-card-product-discount"]').text()).toContain('8.5 折')
  })

  it('draws neither badge nor strikethrough without an original price', () => {
    const wrapper = mount(ProductCard, { props: { data: product({ originalAmount: null }) }, global })

    expect(wrapper.find('[data-testid="product-card-discount"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="product-card-original-price"]').exists()).toBe(false)
  })

  it('does not compare a points price against a cash original', () => {
    const wrapper = mount(ProductCard, {
      props: {
        data: product({ minPriceAmount: null, minPricePoints: 500, originalPoints: null, originalAmount: '40.00' })
      },
      global
    })

    // 积分与现金没有汇率，拿它们算折扣得出的数字没有含义
    expect(wrapper.find('[data-testid="product-card-original-price"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="product-card-discount"]').exists()).toBe(false)
  })

  it('marks a running flash sale with its own badge, by the rate the server gave', () => {
    const wrapper = mount(ProductCard, {
      props: { data: product({ minPriceAmount: '33.92', originalPoints: null, originalAmount: '39.90', productDiscount: { name: null, rate: '0.85', endsAt: '2026-10-27T08:00:00Z' } }) },
      global
    })

    expect(wrapper.get('[data-testid="product-card-product-discount"]').text()).toContain('限时 8.5 折')
    // 不再叠一个由价钱倒推的普通折扣角标
    expect(wrapper.find('[data-testid="product-card-discount"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="product-card-original-price"] .sr-only').text()).toBe('¥39.90')
  })

  it('mentions the number of variants only when there is a choice to make', () => {
    expect(mount(ProductCard, { props: { data: product({ skuCount: 5 }) }, global })
      .get('[data-testid="product-card-sku-count"]').text()).toBe('5 种规格')

    // "1 种规格"是废话，占着卡片上本来就紧张的一行
    expect(mount(ProductCard, { props: { data: product({ skuCount: 1 }) }, global })
      .find('[data-testid="product-card-sku-count"]').exists()).toBe(false)
  })

  it('shows the promotion name and real points reference price below the image', () => {
    const wrapper = mount(ProductCard, { props: { data: product({ minPriceAmount: null, minPricePoints: 2500, originalPoints: 5000,
      productDiscount: { name: '消费立减', rate: '0.5', endsAt: null } }) }, global })
    expect(wrapper.get('[data-testid="product-card-product-discount"]').text()).toContain('消费立减')
    expect(wrapper.get('[data-testid="product-card-original-price"] .sr-only').text()).toBe('5000 积分')
    expect(wrapper.find('[data-testid="product-card-from"]').exists()).toBe(false)
    expect(wrapper.find('[data-price-currency="points"]').exists()).toBe(true)
  })
})
