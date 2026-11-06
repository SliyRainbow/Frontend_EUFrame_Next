/**
 * 商户入驻审核台。
 *
 * 回归守护：同商品处置台——DataTable 单元格插槽名必须是 `cell-<key>`，
 * 写错时整行的通过/驳回按钮会静默消失。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import MerchantApplicationsPage from '../../app/pages/admin/commerce/merchant-applications.vue'
import type { MerchantApplicationReviewItem } from '../../app/features/commerce/api/merchant-application-review'

const api = vi.hoisted(() => ({
  fetchMerchantApplications: vi.fn(),
  approveMerchantApplication: vi.fn(),
  rejectMerchantApplication: vi.fn()
}))
vi.mock('../../app/features/commerce/api/merchant-application-review', () => api)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

// Teleport 打桩后对话框内容渲染在 wrapper 内，才能用 data-testid 查询
const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' }, Teleport: true } }

function application(overrides: Partial<MerchantApplicationReviewItem> = {}): MerchantApplicationReviewItem {
  return {
    id: '1',
    applicantUserId: '42',
    shopName: '小马杂货铺',
    intendedProducts: '站点装扮与头像框',
    formVersion: 1,
    extraFields: {},
    status: 'PENDING',
    reviewNote: null,
    reviewedAt: null,
    merchantId: null,
    reviewerUserId: null,
    ...overrides
  }
}

describe('AdminMerchantApplicationsPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of Object.values(api)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    api.fetchMerchantApplications.mockResolvedValue({
      content: [application()], totalElements: 1, totalPages: 1, number: 0, size: 20
    })
  })

  it('renders the shop column and review actions inside a PENDING row', async () => {
    const wrapper = mount(MerchantApplicationsPage, { global })
    await flushPromises()

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(1)
    expect(rows[0]!.text()).toContain('小马杂货铺')
    expect(rows[0]!.text()).toContain('UID 42')
    // 待审申请必须有处置按钮——插槽名写错时这里整组都不存在
    expect(wrapper.find('[data-testid="admin-merchant-approve-1"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-merchant-reject-1"]').exists()).toBe(true)
  })

  it('approves the targeted application and reloads the queue', async () => {
    api.approveMerchantApplication.mockResolvedValue(application({ status: 'APPROVED', merchantId: '9' }))
    const wrapper = mount(MerchantApplicationsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-merchant-approve-1"]').trigger('click')
    await flushPromises()

    expect(api.approveMerchantApplication).toHaveBeenCalledWith('1', '', expect.objectContaining({ apiBase: 'http://localhost:8080', signal: expect.any(AbortSignal) }))
    expect(feedback.success).toHaveBeenCalledOnce()
    expect(api.fetchMerchantApplications).toHaveBeenCalledTimes(2)
  })
})
