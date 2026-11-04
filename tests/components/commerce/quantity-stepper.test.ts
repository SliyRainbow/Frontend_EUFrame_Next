/**
 * 购买数量步进器（商品页、购物车、确认订单共用）。
 *
 * 钉住：只在 [min, max] 里加一减一、到边界按钮置灰；没有上限时加号一直可点；
 * 整体禁用时两个按钮都不可点；测试钩子与无障碍标签按约定生成。
 */
import { mount } from '@vue/test-utils'
import QuantityStepper from '../../../app/components/commerce/QuantityStepper.vue'

function stepper(props: { modelValue: number; max?: number | null; disabled?: boolean }) {
  return mount(QuantityStepper, { props: { testId: 'qty', ...props } })
}

describe('QuantityStepper', () => {
  it('steps by one and reports the new value without changing it itself', async () => {
    const wrapper = stepper({ modelValue: 2, max: 5 })

    await wrapper.get('[data-testid="qty-plus"]').trigger('click')
    await wrapper.get('[data-testid="qty-minus"]').trigger('click')

    expect(wrapper.emitted('update:modelValue')).toEqual([[3], [1]])
    expect(wrapper.get('[data-testid="qty"]').text()).toBe('2')
  })

  it('greys out the button at each bound and never emits past it', async () => {
    const wrapper = stepper({ modelValue: 1, max: 1 })

    expect(wrapper.get('[data-testid="qty-minus"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="qty-plus"]').attributes('disabled')).toBeDefined()
    await wrapper.get('[data-testid="qty-plus"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('keeps plus available without an upper bound and disables both buttons when disabled', async () => {
    const unbounded = stepper({ modelValue: 500 })
    expect(unbounded.get('[data-testid="qty-plus"]').attributes('disabled')).toBeUndefined()

    const disabled = stepper({ modelValue: 3, disabled: true })
    expect(disabled.get('[data-testid="qty-minus"]').attributes('disabled')).toBeDefined()
    expect(disabled.get('[data-testid="qty-plus"]').attributes('disabled')).toBeDefined()
  })

  it('labels the buttons for screen readers and skips test hooks when none are asked for', () => {
    const wrapper = mount(QuantityStepper, { props: { modelValue: 1 } })
    const [minus, plus] = wrapper.findAll('button')

    expect(minus!.attributes('aria-label')).toBe('减少数量')
    expect(plus!.attributes('aria-label')).toBe('增加数量')
    expect(wrapper.find('[data-testid]').exists()).toBe(false)
  })
})
