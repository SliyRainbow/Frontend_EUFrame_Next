import { mount } from '@vue/test-utils'
import ProductPrice from '../../../app/components/commerce/ProductPrice.vue'
import { resetNuxtImportMocks } from '#imports'

describe('ProductPrice', () => {
  beforeEach(() => resetNuxtImportMocks())

  it.each([
    ['20.00', '20'], ['19.90', '19.9'], ['19.99', '19.99'], ['0.00', '0'], ['0.01', '0.01']
  ])('displays %s without redundant fraction digits', (amount, expected) => {
    const wrapper = mount(ProductPrice, { props: { amount } })
    expect(wrapper.get('[data-price-currency="money"]').text()).toBe('¥')
    expect(wrapper.get('[data-price-amount="money"]').text()).toBe(expected)
    expect(wrapper.find('[data-price-currency="points"]').exists()).toBe(false)
  })

  it('uses the existing points icon and preserves an accessible currency label', () => {
    const wrapper = mount(ProductPrice, { props: { points: 500 } })
    expect(wrapper.find('[data-price-currency="points"]').exists()).toBe(true)
    expect(wrapper.get('[data-price-amount="points"]').text()).toBe('500')
    expect(wrapper.get('.sr-only').text()).toBe('500 积分')
    expect(wrapper.get('.product-price__option').text()).toBe('500')
    expect(wrapper.find('[data-price-currency="money"]').exists()).toBe(false)
  })

  it('preserves alternative payment options including zero prices', () => {
    const wrapper = mount(ProductPrice, { props: { amount: '0.00', points: 0 } })
    expect(wrapper.get('.sr-only').text()).toBe('¥0.00 或 0 积分')
    expect(wrapper.get('.product-price__separator').text()).toBe('或')
    expect(wrapper.findAll('[data-price-amount]').map(node => node.text())).toEqual(['0', '0'])
  })

  it('keeps monetary precision outside the numeric interpolation range', async () => {
    const wrapper = mount(ProductPrice, { props: { amount: '9007199254740993.01', animated: true } })
    expect(wrapper.get('[data-price-amount="money"]').text()).toBe('9007199254740993.01')
    await wrapper.setProps({ amount: '9007199254740993.02' })
    expect(wrapper.get('[data-price-amount="money"]').text()).toBe('9007199254740993.02')
    await wrapper.setProps({ amount: '20.00' })
    expect(wrapper.get('[data-price-amount="money"]').text()).toBe('20')
  })
})
