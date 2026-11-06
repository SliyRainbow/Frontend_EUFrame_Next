/**
 * 店主的运费设置、满减编辑器与商品限时折扣对话框。
 *
 * 钉住：运费预填、越界就地提示且不能保存、保存的是规整后的设置；满减按档位编辑、规则不对写明原因、
 * 保存与撤掉都是整份；限时折扣按「几折」填、提交的是折扣率与 ISO 时刻，已有折扣可提前结束；
 * 只读时没有保存按钮。
 */
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import MerchantFlashSaleDialog from '../../../app/components/merchant/MerchantFlashSaleDialog.vue'
import MerchantShippingForm from '../../../app/components/merchant/MerchantShippingForm.vue'
import MerchantSpendDiscountForm from '../../../app/components/merchant/MerchantSpendDiscountForm.vue'
import { fromLocalDateTimeInput } from '../../../app/utils/local-date-time'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'

const api = vi.hoisted(() => ({
  fetchShippingPolicy: vi.fn(),
  saveShippingPolicy: vi.fn(),
  fetchSpendDiscount: vi.fn(),
  saveSpendDiscount: vi.fn(),
  cancelSpendDiscount: vi.fn(),
  fetchFlashSale: vi.fn(),
  saveFlashSale: vi.fn(),
  cancelFlashSale: vi.fn()
}))
vi.mock('../../../app/features/commerce/api/merchant-promotion', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../app/features/commerce/api/merchant-promotion')>()),
  ...api
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' }, Teleport: true } }

async function type(wrapper: VueWrapper, testId: string, value: string) {
  const field = wrapper.get(`[data-testid="${testId}"]`)
  ;(field.element as HTMLElement & { value: string }).value = value
  await field.trigger('input')
}

describe('MerchantShippingForm', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    api.fetchShippingPolicy.mockReset().mockResolvedValue({ feeAmount: '8.00', feePoints: 80, freeOverAmount: '99.00', freeOverPoints: null })
    api.saveShippingPolicy.mockReset().mockImplementation(async (policy: unknown) => policy)
    for (const spy of Object.values(feedback)) spy.mockClear()
  })

  it('prefills the saved policy and shows what buyers will read', async () => {
    const wrapper = mount(MerchantShippingForm, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="merchant-shipping-feeAmount"]').attributes('value')).toBe('8.00')
    expect(wrapper.get('[data-testid="merchant-shipping-preview"]').text()).toContain('运费 ¥8 或 80 积分，满 ¥99 包邮')
  })

  it('refuses a fee out of range on the spot and saves the tidied policy', async () => {
    const wrapper = mount(MerchantShippingForm, { global })
    await flushPromises()

    await type(wrapper, 'merchant-shipping-feeAmount', '1000')
    expect(wrapper.get('[data-testid="merchant-shipping-feeAmount"]').attributes('error')).toBeDefined()
    expect(wrapper.get('[data-testid="merchant-shipping-save"]').attributes('disabled')).toBeDefined()

    await type(wrapper, 'merchant-shipping-feeAmount', ' 6.5 ')
    await type(wrapper, 'merchant-shipping-freeOverAmount', '')
    await wrapper.get('[data-testid="merchant-shipping-form"]').trigger('submit')
    await flushPromises()

    expect(api.saveShippingPolicy).toHaveBeenCalledWith(
      { feeAmount: '6.5', feePoints: 80, freeOverAmount: null, freeOverPoints: null }, expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('运费已保存')
  })

  it('only shows the policy while the shop cannot sell', async () => {
    const wrapper = mount(MerchantShippingForm, { props: { readonly: true }, global })
    await flushPromises()

    expect(wrapper.find('[data-testid="merchant-shipping-save"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="merchant-shipping-feeAmount"]').attributes('disabled')).toBeDefined()
  })

  it('discards a shipping policy save after the account changes', async () => {
    let finish!: (policy: unknown) => void
    api.saveShippingPolicy.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    const wrapper = mount(MerchantShippingForm, { global })
    await flushPromises()
    await wrapper.get('[data-testid="merchant-shipping-form"]').trigger('submit')
    useAuthSession().invalidateSession()
    finish({ feeAmount: '8.00', feePoints: 80, freeOverAmount: null, freeOverPoints: null })
    await flushPromises()
    expect(wrapper.find('[data-testid="merchant-shipping-form"]').exists()).toBe(false)
    expect(feedback.success).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})

describe('MerchantSpendDiscountForm', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    api.fetchSpendDiscount.mockReset().mockResolvedValue(null)
    api.saveSpendDiscount.mockReset().mockImplementation(async (discount: unknown) => discount)
    api.cancelSpendDiscount.mockReset().mockResolvedValue(undefined)
    for (const spy of Object.values(feedback)) spy.mockClear()
  })

  it('builds the tiers, says why they do not work yet, and saves the whole offer', async () => {
    const wrapper = mount(MerchantSpendDiscountForm, { global })
    await flushPromises()

    await type(wrapper, 'merchant-spend-discount-threshold-0', '100')
    await type(wrapper, 'merchant-spend-discount-discount-0', '10')
    await wrapper.get('[data-testid="merchant-spend-discount-add"]').trigger('click')
    await type(wrapper, 'merchant-spend-discount-threshold-1', '200')
    await type(wrapper, 'merchant-spend-discount-discount-1', '10')
    // 买得多反而减得一样多：写明原因，不能保存
    expect(wrapper.get('[data-testid="merchant-spend-discount-problem"]').text()).toBe('门槛越高，减得应当越多')
    expect(wrapper.get('[data-testid="merchant-spend-discount-save"]').attributes('disabled')).toBeDefined()

    await type(wrapper, 'merchant-spend-discount-discount-1', '30')
    expect(wrapper.get('[data-testid="merchant-spend-discount-preview"]').text()).toContain('满 100 减 10 · 满 200 减 30')
    await wrapper.get('[data-testid="merchant-spend-discount-form"]').trigger('submit')
    await flushPromises()

    expect(api.saveSpendDiscount).toHaveBeenCalledWith({
      tiers: [{ threshold: '100', discount: '10' }, { threshold: '200', discount: '30' }], startsAt: null, endsAt: null
    }, expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('满减已保存')
    expect(wrapper.get('[data-testid="merchant-spend-discount-status"]').text()).toBe('进行中')
  })

  it('withdraws a running offer as a whole', async () => {
    api.fetchSpendDiscount.mockResolvedValue({ tiers: [{ threshold: '100.00', discount: '10.00' }], startsAt: null, endsAt: null })
    const wrapper = mount(MerchantSpendDiscountForm, { global })
    await flushPromises()

    await wrapper.get('[data-testid="merchant-spend-discount-withdraw"]').trigger('click')
    await flushPromises()

    expect(api.cancelSpendDiscount).toHaveBeenCalled()
    expect(feedback.success).toHaveBeenCalledWith('满减已撤掉')
    expect(wrapper.find('[data-testid="merchant-spend-discount-withdraw"]').exists()).toBe(false)
  })

  it('discards a cancelled offer response after logout', async () => {
    api.fetchSpendDiscount.mockResolvedValue({ tiers: [{ threshold: '100', discount: '10' }], startsAt: null, endsAt: null })
    let finish!: () => void
    api.cancelSpendDiscount.mockReturnValueOnce(new Promise<void>(resolve => { finish = resolve }))
    const wrapper = mount(MerchantSpendDiscountForm, { global })
    await flushPromises()
    await wrapper.get('[data-testid="merchant-spend-discount-withdraw"]').trigger('click')
    useAuthSession().invalidateSession()
    finish()
    await flushPromises()
    expect(wrapper.find('[data-testid="merchant-spend-discount-form"]').exists()).toBe(false)
    expect(feedback.success).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})

describe('MerchantFlashSaleDialog', () => {
  const PRODUCT = { id: '31', title: '亚克力立牌' }

  beforeEach(() => {
    resetNuxtImportMocks()
    api.fetchFlashSale.mockReset().mockResolvedValue(null)
    api.saveFlashSale.mockReset().mockImplementation(async (productId: string, input: Record<string, string>) => ({ productId, ...input }))
    api.cancelFlashSale.mockReset().mockResolvedValue(undefined)
    for (const spy of Object.values(feedback)) spy.mockClear()
  })

  it('sets a sale in tenths and sends the rate with ISO times', async () => {
    const wrapper = mount(MerchantFlashSaleDialog, { props: { product: PRODUCT }, global })
    await flushPromises()

    await type(wrapper, 'merchant-flash-sale-tenths', '10')
    expect(wrapper.get('[data-testid="merchant-flash-sale-save"]').attributes('disabled')).toBeDefined()
    await type(wrapper, 'merchant-flash-sale-tenths', '8.5')
    await type(wrapper, 'merchant-flash-sale-starts-at', '2099-10-20T08:00')
    await type(wrapper, 'merchant-flash-sale-ends-at', '2099-10-27T08:00')
    await wrapper.get('[data-testid="merchant-flash-sale-save"]').trigger('click')
    await flushPromises()

    expect(api.saveFlashSale).toHaveBeenCalledWith('31', {
      rate: '0.85',
      startsAt: fromLocalDateTimeInput('2099-10-20T08:00'),
      endsAt: fromLocalDateTimeInput('2099-10-27T08:00')
    }, expect.anything())
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('refuses a sale longer than a month and ends an existing one early', async () => {
    api.fetchFlashSale.mockResolvedValue({ productId: '31', rate: '0.80', startsAt: '2026-10-01T00:00:00Z', endsAt: '2099-10-27T08:00:00Z' })
    const wrapper = mount(MerchantFlashSaleDialog, { props: { product: PRODUCT }, global })
    await flushPromises()
    expect(wrapper.get('[data-testid="merchant-flash-sale-tenths"]').attributes('value')).toBe('8')

    await type(wrapper, 'merchant-flash-sale-starts-at', '2099-01-01T00:00')
    await type(wrapper, 'merchant-flash-sale-ends-at', '2099-03-01T00:00')
    expect(wrapper.get('[data-testid="merchant-flash-sale-problem"]').text()).toContain('最长 31 天')

    await wrapper.get('[data-testid="merchant-flash-sale-end"]').trigger('click')
    await flushPromises()
    expect(api.cancelFlashSale).toHaveBeenCalledWith('31', expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('限时折扣已结束')
  })

  it('does not close a different product when ending the previous product offer completes', async () => {
    api.fetchFlashSale.mockResolvedValueOnce({ productId: '31', rate: '0.8', startsAt: '2026-10-01T00:00:00Z', endsAt: '2099-10-27T08:00:00Z' })
    let finish!: () => void
    api.cancelFlashSale.mockReturnValueOnce(new Promise<void>(resolve => { finish = resolve }))
    const wrapper = mount(MerchantFlashSaleDialog, { props: { product: PRODUCT }, global })
    await flushPromises()
    await wrapper.get('[data-testid="merchant-flash-sale-end"]').trigger('click')
    await wrapper.setProps({ product: { id: '32', title: '另一个商品' } })
    await flushPromises()
    finish()
    await flushPromises()
    expect(wrapper.emitted('close')).toBeUndefined()
    expect(feedback.success).not.toHaveBeenCalled()
    expect(api.cancelFlashSale.mock.calls[0]![1].signal.aborted).toBe(true)
    wrapper.unmount()
  })
})
