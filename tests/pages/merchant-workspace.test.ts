/**
 * 商户平台的工作台与店铺设置。
 *
 * 钉住：待办数字与直达链接、停用提示、以及被平台停用的店改不了店铺资料
 * （只给只读概览与停用提示）；店铺头像跟表单一起保存，没设时预览店主本人的头像；
 * 退货地址属于履约：被暂停的店照样能改，关闭的店只读。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { resetNuxtImportMocks, routeLeaveGuards } from '#imports'
import ShopAvatarField from '../../app/components/commerce/ShopAvatarField.vue'
import MerchantReturnAddressForm from '../../app/components/merchant/MerchantReturnAddressForm.vue'
import MerchantShippingForm from '../../app/components/merchant/MerchantShippingForm.vue'
import MerchantDashboardPage from '../../app/pages/merchant/index.vue'
import MerchantSettingsPage from '../../app/pages/merchant/settings.vue'
import { useMerchantWorkspace } from '../../app/composables/commerce/useMerchantWorkspace'
import { useMerchantOrderSummary } from '../../app/composables/commerce/useMerchantOrderSummary'
import { ApiError } from '../../app/services/http'
import type { MerchantWorkspace } from '../../app/features/commerce/model/merchantWorkspace'

const workspaceApi = vi.hoisted(() => ({ fetchMyShop: vi.fn(), updateShopProfile: vi.fn() }))
vi.mock('../../app/features/commerce/api/merchantWorkspace', () => workspaceApi)

const merchantOrderApi = vi.hoisted(() => ({
  fetchMerchantOrders: vi.fn(),
  fetchMerchantOrderDetail: vi.fn(),
  fetchMerchantOrderSummary: vi.fn(),
  shipMerchantOrder: vi.fn()
}))
vi.mock('../../app/features/commerce/api/merchantOrder', () => merchantOrderApi)

const financeApi = vi.hoisted(() => ({ fetchSettlementSummary: vi.fn() }))
vi.mock('../../app/features/commerce/api/merchantFinance', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../app/features/commerce/api/merchantFinance')>()),
  ...financeApi
}))

const returnAddressApi = vi.hoisted(() => ({ fetchReturnAddress: vi.fn(), saveReturnAddress: vi.fn() }))
vi.mock('../../app/features/commerce/api/merchantAfterSale', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../app/features/commerce/api/merchantAfterSale')>()),
  ...returnAddressApi
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

// 裁剪器是重型画布组件，页面用例只关心头像一栏交回来的地址
vi.mock('../../app/components/shared/ImageCropperDialog.vue', () => ({
  default: defineComponent({ name: 'ImageCropperDialog', setup: () => () => h('div') })
}))

const profileState = vi.hoisted(() => ({ profile: { value: null as { avatar?: string } | null } }))
vi.mock('../../app/composables/user/useCurrentUserProfile', () => ({ useCurrentUserProfile: () => profileState }))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

/** 驱动 Material Web 文本框：与站内其它表单测试同一手法（见 admin-commerce-categories）。 */
function setFieldValue(wrapper: ReturnType<typeof mount>, testId: string, value: string) {
  const field = wrapper.get(`[data-testid="${testId}"]`)
  ;(field.element as HTMLElement & { value: string }).value = value
  return field.trigger('input')
}

function workspace(overrides: Partial<MerchantWorkspace> = {}): MerchantWorkspace {
  return {
    merchantId: '11',
    displayName: '夜流的小铺',
    summary: '手作周边',
    logoUrl: null,
    avatarUrl: null,
    status: 'ACTIVE',
    tierCode: 'STANDARD',
    active: true,
    canFulfilOrders: true,
    ...overrides
  }
}

describe('MerchantDashboardPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    // 商户身份存在共享的 useState 里（生产上换账号也是靠这个 reset 清的），
    // 不清会让上一个用例的店铺渗进下一个用例
    useMerchantWorkspace().reset()
    useMerchantOrderSummary().reset()
    for (const mock of Object.values(workspaceApi)) mock.mockReset()
    for (const mock of Object.values(merchantOrderApi)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    workspaceApi.fetchMyShop.mockResolvedValue(workspace())
    merchantOrderApi.fetchMerchantOrderSummary.mockResolvedValue(
      { PENDING_PAYMENT: 3, PAID: 2, SHIPPED: 1, FULFILLED: 9, CANCELLED: 0 })
    financeApi.fetchSettlementSummary.mockReset().mockResolvedValue({
      settledNetAmount: '475', settledCommissionAmount: '25', settledPoints: 800, settledOrders: 3, pendingAmount: '79.8',
      pendingPoints: 0, withdrawingAmount: '0', withdrawnAmount: '200', availableAmount: '275'
    })
  })

  it('follows the to-do cards with what can be withdrawn, linking to the funds page', async () => {
    const wrapper = mount(MerchantDashboardPage, { global })
    await flushPromises()

    const card = wrapper.get('[data-testid="merchant-dashboard-available"]')
    expect(card.text()).toContain('可提现')
    expect(card.text()).toContain('¥275.00')
    expect(card.attributes('href')).toBe('/merchant/finance')
    expect(wrapper.get('[data-testid="merchant-dashboard-visit-shop"]').attributes('href')).toBe('/market/shops/11')
  })

  it('does not show zero when what can be withdrawn could not be loaded', async () => {
    financeApi.fetchSettlementSummary.mockRejectedValue(new Error('offline'))
    const wrapper = mount(MerchantDashboardPage, { global })
    await flushPromises()

    // 「查不到」不能说成「没有钱」；卡片照常能点进资金页
    const card = wrapper.get('[data-testid="merchant-dashboard-available"]')
    expect(card.text()).toContain('—')
    expect(card.text()).not.toContain('¥0.00')
    expect(card.attributes('href')).toBe('/merchant/finance')
  })

  it('shows the to-do counts with links into the matching filter', async () => {
    const wrapper = mount(MerchantDashboardPage, { global })
    await flushPromises()

    const toShip = wrapper.get('[data-testid="merchant-todo-paid"]')
    expect(toShip.text()).toContain('2')
    // 点待发货要直接落到订单页的对应筛选，而不是全部订单
    expect(toShip.attributes('href')).toBe('/merchant/orders?status=PAID')
    expect(wrapper.get('[data-testid="merchant-todo-shipped"]').text()).toContain('1')
    expect(wrapper.get('[data-testid="merchant-todo-pending_payment"]').text()).toContain('3')
  })

  it('leads with the suspension notice when the shop cannot trade', async () => {
    // 店主必须先知道店铺不能经营，再去看待办
    workspaceApi.fetchMyShop.mockResolvedValue(workspace({ status: 'SUSPENDED', active: false }))

    const wrapper = mount(MerchantDashboardPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="merchant-suspended-notice"]').exists()).toBe(true)
  })

  it('renders order status distribution and funds breakdown charts from live merchant summaries', async () => {
    const wrapper = mount(MerchantDashboardPage, {
      global: {
        ...global,
        stubs: {
          ...global.stubs,
          MaterialChart: { props: ['kind'], template: '<div :data-chart-kind="kind" />' }
        }
      }
    })
    await flushPromises()

    const statusChart = wrapper.get('[data-testid="merchant-order-status-chart"]')
    expect(statusChart.text()).toContain('订单状态分布')
    expect(statusChart.text()).toContain('15')
    expect(statusChart.find('[data-chart-kind="distribution"]').exists()).toBe(true)

    const fundsChart = wrapper.get('[data-testid="merchant-funds-chart"]')
    expect(fundsChart.text()).toContain('店铺资金构成')
    expect(fundsChart.text()).toContain('已结算 3 单')
    expect(fundsChart.find('[data-chart-kind="comparison"]').exists()).toBe(true)
  })

  it('marks an aborted settlement summary fetch as silent when leaving the dashboard mid-request', async () => {
    const abortedError = new ApiError(0, 'aborted')
    financeApi.fetchSettlementSummary.mockImplementation(({ signal }: { signal: AbortSignal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(abortedError), { once: true })
    }))

    const wrapper = mount(MerchantDashboardPage, {
      global: {
        ...global,
        stubs: { ...global.stubs, MaterialChart: true }
      }
    })
    await flushPromises()
    wrapper.unmount()
    await flushPromises()

    expect(abortedError.silent).toBe(true)
  })
})

describe('MerchantSettingsPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    // 商户身份存在共享的 useState 里（生产上换账号也是靠这个 reset 清的），
    // 不清会让上一个用例的店铺渗进下一个用例
    useMerchantWorkspace().reset()
    useMerchantOrderSummary().reset()
    for (const mock of Object.values(workspaceApi)) mock.mockReset()
    for (const mock of Object.values(merchantOrderApi)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    workspaceApi.fetchMyShop.mockResolvedValue(workspace())
    profileState.profile = ref({ avatar: 'https://cdn.example.com/owner.png' })
    returnAddressApi.fetchReturnAddress.mockReset().mockResolvedValue({
      receiverName: '夜流', receiverPhone: '13800000000', province: '浙江省', city: '杭州市',
      district: null, detail: '文三路 100 号', postalCode: null
    })
    returnAddressApi.saveReturnAddress.mockReset()
  })

  it('shows the return address under the shop details, prefilled', async () => {
    const wrapper = mount(MerchantSettingsPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="merchant-return-address"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="merchant-return-address-detail"]').attributes('value')).toBe('文三路 100 号')
    expect(wrapper.find('[data-testid="merchant-return-address-save"]').exists()).toBe(true)
  })

  it('still lets a suspended shop keep its return address up to date', async () => {
    // 暂停的店不能改店铺资料，但售后照样要处理：退货地址属于履约
    workspaceApi.fetchMyShop.mockResolvedValue(workspace({ status: 'SUSPENDED', active: false, canFulfilOrders: true }))
    const wrapper = mount(MerchantSettingsPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="merchant-settings-form"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="merchant-return-address-save"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="merchant-return-address-city"]').attributes('disabled')).toBeUndefined()
  })

  it('leaves a closed shop\'s return address read-only', async () => {
    workspaceApi.fetchMyShop.mockResolvedValue(workspace({ status: 'CLOSED', active: false, canFulfilOrders: false }))
    const wrapper = mount(MerchantSettingsPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="merchant-return-address-save"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="merchant-return-address-city"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="merchant-suspended-notice"]').attributes('data-restriction')).toBe('closed')
  })

  it('prefills the form from the server value', async () => {
    const wrapper = mount(MerchantSettingsPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="merchant-settings-display-name"]').attributes('value')).toBe('夜流的小铺')
    expect(wrapper.get('[data-testid="merchant-settings-summary"]').attributes('value')).toBe('手作周边')
  })

  it('turns blank optional fields into null rather than empty strings', async () => {
    workspaceApi.updateShopProfile.mockResolvedValue(workspace({ displayName: '新名字' }))
    const wrapper = mount(MerchantSettingsPage, { global })
    await flushPromises()

    await setFieldValue(wrapper, 'merchant-settings-display-name', '新名字')
    await setFieldValue(wrapper, 'merchant-settings-summary', '   ')
    await wrapper.get('[data-testid="merchant-settings-form"]').trigger('submit')
    await flushPromises()

    // 空串与「没填」在后端是同一件事，统一送 null 更直白
    expect(workspaceApi.updateShopProfile).toHaveBeenCalledWith(
      { displayName: '新名字', summary: null, logoUrl: null }, expect.anything())
    expect(feedback.success).toHaveBeenCalledOnce()
  })

  it("previews the owner's own avatar while the shop has none, and saves an uploaded one with the form", async () => {
    workspaceApi.updateShopProfile.mockResolvedValue(workspace({ logoUrl: '/api/uploads/2026/09/24/shop.jpg' }))
    const wrapper = mount(MerchantSettingsPage, { global })
    await flushPromises()

    const avatarField = wrapper.findComponent(ShopAvatarField)
    // 能编辑这张表单的只有店主本人：默认预览就是他自己的头像
    expect(avatarField.props('fallbackUrl')).toBe('https://cdn.example.com/owner.png')
    expect(avatarField.props('unsaved')).toBe(false)

    avatarField.vm.$emit('update:modelValue', '/api/uploads/2026/09/24/shop.jpg')
    await flushPromises()
    // 上传不等于保存：先提示保存后生效
    expect(wrapper.find('[data-testid="shop-avatar-unsaved"]').exists()).toBe(true)

    await wrapper.get('[data-testid="merchant-settings-form"]').trigger('submit')
    await flushPromises()
    expect(workspaceApi.updateShopProfile).toHaveBeenCalledWith(
      { displayName: '夜流的小铺', summary: '手作周边', logoUrl: '/api/uploads/2026/09/24/shop.jpg' }, expect.anything())
    expect(wrapper.find('[data-testid="shop-avatar-unsaved"]').exists()).toBe(false)
  })

  it('restoring the default avatar clears the custom one', async () => {
    workspaceApi.fetchMyShop.mockResolvedValue(workspace({ logoUrl: 'https://cdn.example.com/shop.png' }))
    workspaceApi.updateShopProfile.mockResolvedValue(workspace())
    const wrapper = mount(MerchantSettingsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="shop-avatar-reset"]').trigger('click')
    await wrapper.get('[data-testid="merchant-settings-form"]').trigger('submit')
    await flushPromises()

    // 送 null = 不设店铺头像，买家看到店主的个人头像
    expect(workspaceApi.updateShopProfile).toHaveBeenCalledWith(
      expect.objectContaining({ logoUrl: null }), expect.anything())
  })

  it('gives a suspended shop the suspension notice instead of the form', async () => {
    workspaceApi.fetchMyShop.mockResolvedValue(workspace({ status: 'SUSPENDED', active: false }))

    const wrapper = mount(MerchantSettingsPage, { global })
    await flushPromises()

    // 停用的店只读：后端会拒绝改店铺资料，表单给了也只能换来一个报错
    expect(wrapper.find('[data-testid="merchant-settings-form"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="merchant-suspended-notice"]').exists()).toBe(true)
    // 状态与分级仍然看得到——它们是平台定的，但店主有权知道
    const overview = wrapper.get('[data-testid="merchant-settings-overview"]')
    expect(overview.text()).toContain('已停用')
    expect(overview.text()).toContain('STANDARD')
  })

  it('an empty shop name keeps the submit button disabled', async () => {
    const wrapper = mount(MerchantSettingsPage, { global })
    await flushPromises()

    // 粘贴带来的首尾空格不算已填写（与后端 Merchant 的不变量同口径）
    await setFieldValue(wrapper, 'merchant-settings-display-name', '   ')

    expect(wrapper.get('[data-testid="merchant-settings-submit"]').attributes('disabled')).toBeDefined()
  })

  it('guards navigation via UnsavedChangesGuard for shop profile and sub-form edits', async () => {
    workspaceApi.updateShopProfile.mockResolvedValue(workspace({ displayName: '改名小铺' }))
    const wrapper = mount(MerchantSettingsPage, { global })
    await flushPromises()

    const leave = () => routeLeaveGuards.at(-1)?.()
    expect(leave()).toBe(true)

    // 1. Shop profile edit triggers guard and clears after saving
    await setFieldValue(wrapper, 'merchant-settings-display-name', '改名小铺')
    await nextTick()
    const profileDecision = leave()
    expect(profileDecision).toBeInstanceOf(Promise)
    await nextTick()
    expect(wrapper.find('[data-testid="unsaved-changes-dialog"]').exists()).toBe(true)
    await wrapper.get('[data-testid="unsaved-changes-stay"]').trigger('click')
    await expect(profileDecision).resolves.toBe(false)

    await wrapper.get('[data-testid="merchant-settings-form"]').trigger('submit')
    await flushPromises()
    expect(leave()).toBe(true)

    // 2. Shipping sub-form dirty-change triggers guard and clears when clean again
    const shippingForm = wrapper.findComponent(MerchantShippingForm)
    shippingForm.vm.$emit('dirty-change', true)
    await nextTick()
    const shippingDecision = leave()
    expect(shippingDecision).toBeInstanceOf(Promise)
    await nextTick()
    await wrapper.get('[data-testid="unsaved-changes-stay"]').trigger('click')
    await expect(shippingDecision).resolves.toBe(false)

    shippingForm.vm.$emit('dirty-change', false)
    await nextTick()
    expect(leave()).toBe(true)

    // 3. Return address sub-form dirty-change triggers guard and clears when clean again
    const returnAddressForm = wrapper.findComponent(MerchantReturnAddressForm)
    returnAddressForm.vm.$emit('dirty-change', true)
    await nextTick()
    const returnAddressDecision = leave()
    expect(returnAddressDecision).toBeInstanceOf(Promise)
    await nextTick()
    await wrapper.get('[data-testid="unsaved-changes-stay"]').trigger('click')
    await expect(returnAddressDecision).resolves.toBe(false)

    returnAddressForm.vm.$emit('dirty-change', false)
    await nextTick()
    expect(leave()).toBe(true)

    wrapper.unmount()
  })
})
