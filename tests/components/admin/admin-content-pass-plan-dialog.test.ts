/**
 * 后台的通行证套餐编辑框：选分级（成人分级写明只卖给成年人），共用的名称、标价、时长字段；
 * 点过保存才亮出错误；新建与编辑各走各的接口，草稿带分级。
 */
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import AdminContentPassPlanDialog from '../../../app/components/admin/AdminContentPassPlanDialog.vue'
import type { PassPlan } from '../../../app/features/content-pass/api/content-pass-admin'

const api = vi.hoisted(() => ({ createPassPlan: vi.fn(), updatePassPlan: vi.fn() }))
vi.mock('../../../app/features/content-pass/api/content-pass-admin', () => api)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' }, Teleport: true } }

const YEAR: PassPlan = {
  id: '9', name: '成人年卡', description: null, rating: 'ADULT', durationDays: 365, pricePoints: null, priceAmount: '60.00',
  listed: true, sortOrder: 0, purchaseCount: 3
}

async function type(wrapper: VueWrapper, testId: string, value: string) {
  const field = wrapper.get(`[data-testid="${testId}"]`)
  ;(field.element as HTMLElement & { value: string }).value = value
  await field.trigger('input')
}

describe('AdminContentPassPlanDialog', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    api.createPassPlan.mockReset()
    api.updatePassPlan.mockReset()
  })

  it('creates a plan with the chosen rating once the form is valid', async () => {
    api.createPassPlan.mockResolvedValue({ ...YEAR, id: '10', rating: 'TEEN' })
    const wrapper = mount(AdminContentPassPlanDialog, { props: { open: true, editing: null }, global })

    expect(wrapper.find('[data-testid="admin-content-pass-plan-adult-hint"]').exists()).toBe(true)
    await wrapper.get('[data-testid="admin-content-pass-plan-save"]').trigger('click')
    expect(wrapper.get('[data-testid="admin-content-pass-plan-name"]').attributes('error')).toBeDefined()
    expect(api.createPassPlan).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="admin-content-pass-plan-rating-teen"]').trigger('click')
    expect(wrapper.find('[data-testid="admin-content-pass-plan-adult-hint"]').exists()).toBe(false)
    await type(wrapper, 'admin-content-pass-plan-name', ' 青少年月卡 ')
    await type(wrapper, 'admin-content-pass-plan-price-points', '300')
    await wrapper.get('[data-testid="admin-content-pass-plan-save"]').trigger('click')
    await flushPromises()

    expect(api.createPassPlan).toHaveBeenCalledWith({
      name: '青少年月卡', description: null, rating: 'TEEN', pricePoints: 300, priceAmount: null, durationDays: 30,
      listed: false, sortOrder: 0
    }, expect.anything())
    expect(wrapper.emitted('saved')).toHaveLength(1)
  })

  it('edits an existing plan in place', async () => {
    api.updatePassPlan.mockResolvedValue(YEAR)
    const wrapper = mount(AdminContentPassPlanDialog, { props: { open: true, editing: YEAR }, global })

    await type(wrapper, 'admin-content-pass-plan-price-amount', '58.80')
    await wrapper.get('[data-testid="admin-content-pass-plan-save"]').trigger('click')
    await flushPromises()

    expect(api.updatePassPlan).toHaveBeenCalledWith('9', expect.objectContaining({
      name: '成人年卡', rating: 'ADULT', priceAmount: '58.80', durationDays: 365, listed: true
    }), expect.anything())
    expect(api.createPassPlan).not.toHaveBeenCalled()
  })
})
