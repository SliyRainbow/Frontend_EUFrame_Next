/**
 * 用户中心「商户入驻」页：
 * - 已核准入驻的商户展示身份证/登记证式的「商户入驻凭证」资料卡（不渲染进入商户中心按钮；日常经营入口收拢到侧栏用户菜单）
 * - 未入驻且无待审申请时渲染入驻申请表单
 * - 申请待审时渲染审核状态卡与撤回按钮
 */
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import AccountMerchantPage from '../../app/pages/account/merchant.vue'
import type { MerchantApplication } from '../../app/features/commerce/model/merchantApplication'
import type { MerchantWorkspace } from '../../app/features/commerce/model/merchantWorkspace'

const applicationApi = vi.hoisted(() => ({
  fetchMyMerchantApplication: vi.fn(),
  submitMerchantApplication: vi.fn(),
  withdrawMerchantApplication: vi.fn()
}))
vi.mock('../../app/features/commerce/api/merchantApplication', () => applicationApi)

const workspaceApi = vi.hoisted(() => ({
  fetchMyShop: vi.fn(),
  updateShopProfile: vi.fn()
}))
vi.mock('../../app/features/commerce/api/merchantWorkspace', () => workspaceApi)

const authState = {
  isAuthenticated: ref(true),
  sessionKey: ref('session-merchant-1'),
  currentUser: ref<{ id: string; username: string; nickname: string } | null>({
    id: '7',
    username: 'shopkeeper',
    nickname: '店主小明'
  })
}
vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => authState
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' }
  }
}

function approvedShop(overrides: Partial<MerchantWorkspace> = {}): MerchantWorkspace {
  return {
    merchantId: '88',
    displayName: '星辰手作工坊',
    logoUrl: '/uploads/shop-88.png',
    avatarUrl: '/uploads/shop-88.png',
    summary: '专注原创亚克力立牌与插画周边设计',
    tierCode: 'STANDARD',
    status: 'ACTIVE',
    active: true,
    canFulfilOrders: true,
    ...overrides
  }
}

function approvedApplication(overrides: Partial<MerchantApplication> = {}): MerchantApplication {
  return {
    id: '501',
    applicantUserId: '7',
    shopName: '星辰手作工坊',
    intendedProducts: '原创插画画集、亚克力立牌、徽章周边',
    formVersion: 1,
    extraFields: {},
    status: 'APPROVED',
    reviewNote: null,
    reviewedAt: '2026-10-15T09:30:00Z',
    merchantId: '88',
    ...overrides
  }
}

let testSeq = 0

describe('AccountMerchantPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    testSeq += 1
    authState.isAuthenticated.value = true
    authState.sessionKey.value = `session-merchant-${testSeq}`
    authState.currentUser.value = { id: '7', username: 'shopkeeper', nickname: '店主小明' }
    applicationApi.fetchMyMerchantApplication.mockReset()
    applicationApi.submitMerchantApplication.mockReset()
    applicationApi.withdrawMerchantApplication.mockReset()
    workspaceApi.fetchMyShop.mockReset()
    workspaceApi.updateShopProfile.mockReset()
  })

  it('renders an ID-card style merchant credential without an enter-workspace button when approved', async () => {
    workspaceApi.fetchMyShop.mockResolvedValue(approvedShop())
    applicationApi.fetchMyMerchantApplication.mockResolvedValue(approvedApplication())

    const wrapper = mount(AccountMerchantPage, { global })
    await flushPromises()

    const credential = wrapper.get('[data-testid="account-merchant-credential"]')
    expect(credential.text()).toContain('商户入驻凭证')
    expect(credential.text()).toContain('登记编号 #88')
    expect(credential.text()).toContain('正常营业')
    expect(credential.text()).toContain('星辰手作工坊')
    expect(credential.text()).toContain('店主小明 · UID 7')
    expect(credential.text()).toContain('STANDARD')
    expect(credential.text()).toContain('可正常上架与履约经营')
    expect(credential.text()).toContain('专注原创亚克力立牌与插画周边设计')
    expect(credential.text()).toContain('原创插画画集、亚克力立牌、徽章周边')
    expect(credential.text()).toContain('左下角用户面板')

    expect(wrapper.find('[data-testid="account-merchant-enter-workspace"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="account-merchant-form"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="account-merchant-status"]').exists()).toBe(false)
  })

  it('renders the onboarding application form when the user has not applied yet', async () => {
    workspaceApi.fetchMyShop.mockResolvedValue(null)
    applicationApi.fetchMyMerchantApplication.mockResolvedValue(null)

    const wrapper = mount(AccountMerchantPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="account-merchant-credential"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="account-merchant-form"]').exists()).toBe(true)
  })

  it('renders pending review status and withdraw button while awaiting review', async () => {
    workspaceApi.fetchMyShop.mockResolvedValue(null)
    applicationApi.fetchMyMerchantApplication.mockResolvedValue(approvedApplication({
      status: 'PENDING',
      reviewedAt: null
    }))

    const wrapper = mount(AccountMerchantPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="account-merchant-credential"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="account-merchant-status"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="account-merchant-withdraw"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="account-merchant-form"]').exists()).toBe(false)
  })

  it('shows LoadErrorState with pending guard on load failure and recovers on retry', async () => {
    let resolveRetry!: (value: MerchantApplication | null) => void
    workspaceApi.fetchMyShop.mockResolvedValue(null)
    applicationApi.fetchMyMerchantApplication
      .mockRejectedValueOnce(new Error('merchant load failed'))
      .mockImplementationOnce(() => new Promise((resolve) => { resolveRetry = resolve }))

    const wrapper = mount(AccountMerchantPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="account-merchant-error"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="account-merchant-form"]').exists()).toBe(false)

    await wrapper.get('[data-testid="account-merchant-retry"]').trigger('click')
    expect(wrapper.get('[data-testid="account-merchant-retry"]').attributes('disabled')).toBeDefined()

    resolveRetry(null)
    await flushPromises()

    expect(wrapper.find('[data-testid="account-merchant-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="account-merchant-form"]').exists()).toBe(true)
  })
})
