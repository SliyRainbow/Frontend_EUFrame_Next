/**
 * 店铺设置里的退货地址。
 *
 * 钉住：预填已有地址；还没设时说清后果（不能同意退货退款）；必填项齐了才能保存，保存时去掉首尾空白、
 * 选填项留空送 null；只读时字段禁用、没有保存按钮；取不到时给重试而不是一张空表单。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import MerchantReturnAddressForm from '../../../app/components/merchant/MerchantReturnAddressForm.vue'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'

const api = vi.hoisted(() => ({ fetchReturnAddress: vi.fn(), saveReturnAddress: vi.fn() }))
vi.mock('../../../app/features/commerce/api/merchant-after-sale', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../app/features/commerce/api/merchant-after-sale')>()),
  ...api
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const ADDRESS = {
  receiverName: '夜流', receiverPhone: '13800000000', province: '浙江省', city: '杭州市',
  district: '西湖区', detail: '文三路 100 号', postalCode: '310012'
}

async function fill(wrapper: ReturnType<typeof mount>, field: string, value: string) {
  const input = wrapper.get(`[data-testid="merchant-return-address-${field}"]`)
  ;(input.element as HTMLInputElement).value = value
  await input.trigger('input')
}

describe('MerchantReturnAddressForm', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    api.fetchReturnAddress.mockReset().mockResolvedValue(ADDRESS)
    api.saveReturnAddress.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
  })

  it('prefills the saved address', async () => {
    const wrapper = mount(MerchantReturnAddressForm)
    await flushPromises()

    expect(wrapper.get('[data-testid="merchant-return-address-receiverName"]').attributes('value')).toBe('夜流')
    expect(wrapper.get('[data-testid="merchant-return-address-detail"]').attributes('value')).toBe('文三路 100 号')
    expect(wrapper.find('[data-testid="merchant-return-address-empty"]').exists()).toBe(false)
    // 改地址不影响已经同意的售后：说明里要讲清楚
    expect(wrapper.text()).toContain('修改地址不影响已经同意的售后')
  })

  it('explains what happens without one, and saves only once the required fields are filled', async () => {
    api.fetchReturnAddress.mockResolvedValue(null)
    api.saveReturnAddress.mockImplementation(async (address: unknown) => address)
    const wrapper = mount(MerchantReturnAddressForm)
    await flushPromises()

    expect(wrapper.get('[data-testid="merchant-return-address-empty"]').text()).toContain('无法同意买家的退货退款申请')
    expect(wrapper.get('[data-testid="merchant-return-address-save"]').attributes('disabled')).toBeDefined()

    await fill(wrapper, 'receiverName', ' 夜流 ')
    await fill(wrapper, 'receiverPhone', '13800000000')
    await fill(wrapper, 'province', '浙江省')
    await fill(wrapper, 'city', '杭州市')
    expect(wrapper.get('[data-testid="merchant-return-address-save"]').attributes('disabled')).toBeDefined()
    await fill(wrapper, 'detail', '文三路 100 号 ')
    expect(wrapper.get('[data-testid="merchant-return-address-save"]').attributes('disabled')).toBeUndefined()

    await wrapper.get('[data-testid="merchant-return-address-form"]').trigger('submit')
    await flushPromises()

    expect(api.saveReturnAddress).toHaveBeenCalledWith({
      receiverName: '夜流', receiverPhone: '13800000000', province: '浙江省', city: '杭州市',
      district: null, detail: '文三路 100 号', postalCode: null
    }, expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('退货地址已保存')
    expect(wrapper.find('[data-testid="merchant-return-address-empty"]').exists()).toBe(false)
  })

  it('is read-only for a shop that can no longer fulfil orders', async () => {
    const wrapper = mount(MerchantReturnAddressForm, { props: { readonly: true } })
    await flushPromises()

    expect(wrapper.get('[data-testid="merchant-return-address-receiverName"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="merchant-return-address-save"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="merchant-return-address-readonly"]').text()).toContain('不能再修改')
  })

  it('offers a retry instead of an empty form when the address cannot be loaded', async () => {
    api.fetchReturnAddress.mockRejectedValueOnce(new Error('offline'))
    const wrapper = mount(MerchantReturnAddressForm)
    await flushPromises()

    expect(wrapper.find('[data-testid="merchant-return-address-form"]').exists()).toBe(false)
    await wrapper.get('[data-testid="merchant-return-address-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="merchant-return-address-city"]').attributes('value')).toBe('杭州市')
  })

  it('discards a private address read that completes after logout', async () => {
    let finish!: (address: typeof ADDRESS) => void
    api.fetchReturnAddress.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    const wrapper = mount(MerchantReturnAddressForm)
    useAuthSession().invalidateSession()
    finish(ADDRESS)
    await flushPromises()
    expect(wrapper.find('[data-testid="merchant-return-address-form"]').exists()).toBe(false)
    expect(api.fetchReturnAddress.mock.calls[0]![0].signal.aborted).toBe(true)
    wrapper.unmount()
  })

  it('does not restore a saved address or report success after logout', async () => {
    let finish!: (address: typeof ADDRESS) => void
    api.saveReturnAddress.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    const wrapper = mount(MerchantReturnAddressForm)
    await flushPromises()
    await wrapper.get('[data-testid="merchant-return-address-form"]').trigger('submit')
    useAuthSession().invalidateSession()
    finish(ADDRESS)
    await flushPromises()
    expect(wrapper.find('[data-testid="merchant-return-address-form"]').exists()).toBe(false)
    expect(feedback.success).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})
