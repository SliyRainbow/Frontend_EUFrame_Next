/**
 * 后台的通行证套餐编辑框：选分级（全年龄会员 TEEN / 成人 ADULT），支持自定义名称与时长。
 */
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import AdminContentPassPlanDialog from '../../../app/components/admin/AdminContentPassPlanDialog.vue'
import type { PassPlan } from '../../../app/features/content-pass/api/admin'

const api = vi.hoisted(() => ({ createPassPlan: vi.fn(), updatePassPlan: vi.fn() }))
vi.mock('../../../app/features/content-pass/api/admin', () => api)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' }, Teleport: true } }

const YEAR: PassPlan = {
  id: '9', name: '高级通行证', description: null, rating: 'ADULT', durationDays: 30, pricePoints: 620, priceAmount: null,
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

  it('creates an all-ages or adult plan with points-only pricing once the form is valid', async () => {
    api.createPassPlan.mockResolvedValue({ ...YEAR, id: '10', rating: 'TEEN', durationDays: 90 })
    const wrapper = mount(AdminContentPassPlanDialog, { props: { open: true, editing: null }, global })

    expect(wrapper.find('[data-testid="admin-content-pass-plan-rating-teen"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-content-pass-plan-price-amount"]').exists()).toBe(false)
    await wrapper.get('[data-testid="admin-content-pass-plan-save"]').trigger('click')
    expect(wrapper.get('[data-testid="admin-content-pass-plan-price-points"]').attributes('aria-invalid')).toBeDefined()
    expect(api.createPassPlan).not.toHaveBeenCalled()
    await wrapper.get('[data-testid="admin-content-pass-plan-rating-teen"]').trigger('click')
    await type(wrapper, 'admin-content-pass-plan-duration', '90')
    await type(wrapper, 'admin-content-pass-plan-price-points', '300')
    await wrapper.get('[data-testid="admin-content-pass-plan-save"]').trigger('click')
    await flushPromises()

    expect(api.createPassPlan).toHaveBeenCalledWith({
      name: '全年龄会员通行证', description: null, rating: 'TEEN', pricePoints: 300, priceAmount: null, durationDays: 90,
      listed: false, sortOrder: 0
    }, expect.anything())
    expect(wrapper.emitted('saved')).toHaveLength(1)
  })

  it('edits an existing plan in place with points-only pricing and never submits priceAmount', async () => {
    api.updatePassPlan.mockResolvedValue(YEAR)
    const wrapper = mount(AdminContentPassPlanDialog, { props: { open: true, editing: { ...YEAR, priceAmount: '60.00' } }, global })

    expect(wrapper.find('[data-testid="admin-content-pass-plan-price-amount"]').exists()).toBe(false)
    await type(wrapper, 'admin-content-pass-plan-price-points', '580')
    await wrapper.get('[data-testid="admin-content-pass-plan-save"]').trigger('click')
    await flushPromises()

    expect(api.updatePassPlan).toHaveBeenCalledWith('9', expect.objectContaining({
      name: '高级通行证', rating: 'ADULT', pricePoints: 580, priceAmount: null, durationDays: 30, listed: true
    }), expect.anything())
    expect(api.createPassPlan).not.toHaveBeenCalled()
  })
})
