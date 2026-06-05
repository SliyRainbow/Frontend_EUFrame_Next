import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import ProductCard from '../../../app/components/content/cards/ProductCard.vue'
import type { ProductCardData } from '../../../app/mocks/sample-content'

const baseSample: ProductCardData = {
  id: 'p1', name: '示例商品', price: '¥ 99', sold: 120, ratio: '1:1', thumbHue: 80
}

describe('ProductCard', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('renders name, price and sold', () => {
    const wrapper = mount(ProductCard, { props: { data: baseSample } })
    expect(wrapper.get('[data-testid="product-card-name"]').text()).toBe('示例商品')
    expect(wrapper.get('[data-testid="product-card-price"]').text()).toBe('¥ 99')
    expect(wrapper.get('[data-testid="product-card-sold"]').text()).toContain('120')
  })

  it('hides badge when not provided', () => {
    const wrapper = mount(ProductCard, { props: { data: baseSample } })
    expect(wrapper.find('[data-testid="product-card-badge"]').exists()).toBe(false)
  })

  it('shows new badge with label 上新', () => {
    const wrapper = mount(ProductCard, { props: { data: { ...baseSample, badge: 'new' } } })
    expect(wrapper.get('[data-testid="product-card-badge"]').text()).toBe('上新')
  })

  it('shows sale badge with label 促销', () => {
    const wrapper = mount(ProductCard, { props: { data: { ...baseSample, badge: 'sale' } } })
    expect(wrapper.get('[data-testid="product-card-badge"]').text()).toBe('促销')
  })
})
