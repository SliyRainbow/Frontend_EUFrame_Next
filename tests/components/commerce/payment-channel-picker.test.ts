import { flushPromises, mount } from '@vue/test-utils'
import PaymentChannelPicker from '../../../app/components/commerce/PaymentChannelPicker.vue'

const channels = vi.hoisted(() => ({ fetch: vi.fn() }))
vi.mock('../../../app/features/commerce/api/paymentChannels', () => ({ fetchPaymentChannels: channels.fetch }))

describe('online payment channel selection', () => {
  it('shows only server-enabled channels and lets the buyer choose WeChat', async () => {
    channels.fetch.mockResolvedValue(['ALIPAY', 'WECHAT'])
    const wrapper = mount(PaymentChannelPicker, { props: { modelValue: null } })
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['ALIPAY'])
    await wrapper.get('[data-testid="payment-channel-wechat"]').trigger('change')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['WECHAT'])
    wrapper.unmount()
  })

  it('checks availability without choosing a channel for split orders', async () => {
    channels.fetch.mockResolvedValue(['WECHAT'])
    const wrapper = mount(PaymentChannelPicker, { props: { modelValue: null, deferred: true } })
    await flushPromises()
    expect(wrapper.emitted('availability')?.at(-1)).toEqual([true])
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([null])
    expect(wrapper.find('input').exists()).toBe(false)
    await wrapper.setProps({ deferred: false })
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['WECHAT'])
    wrapper.unmount()
  })

  it('clears the previous selection and offers no fallback channel when none are enabled', async () => {
    channels.fetch.mockResolvedValue([])
    const wrapper = mount(PaymentChannelPicker, { props: { modelValue: 'ALIPAY' } })
    await flushPromises()
    expect(wrapper.findAll('input[type="radio"]')).toHaveLength(0)
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([null])
    wrapper.unmount()
  })
})
