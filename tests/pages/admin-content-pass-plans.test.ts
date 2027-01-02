/**
 * 后台「通行证套餐」页：列出全部套餐（分级、时长、价格、在不在卖、卖出几次）；
 * 卖出过的、在卖的删不了并写明原因；能删的经确认后删除并重新拿一遍。
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import PassPlansPage from '../../app/pages/admin/operations/pass-plans.vue'
import type { PassPlan } from '../../app/features/content-pass/api/admin'

const api = vi.hoisted(() => ({ fetchPassPlans: vi.fn(), deletePassPlan: vi.fn(), createPassPlan: vi.fn(), updatePassPlan: vi.fn() }))
vi.mock('../../app/features/content-pass/api/admin', () => api)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' }, Teleport: true } }

function plan(overrides: Partial<PassPlan>): PassPlan {
  return {
    id: '1', name: '成人月卡', description: null, rating: 'ADULT', durationDays: 30, pricePoints: 500,
    listed: false, sortOrder: 0, purchaseCount: 0, ...overrides
  }
}

describe('admin content pass plans page', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const spy of Object.values(api)) spy.mockReset()
    feedback.success.mockClear()
  })

  it('lists every plan and only lets an unlisted, never sold plan be deleted', async () => {
    api.fetchPassPlans.mockResolvedValue([
      plan({ id: '1', name: '成人年卡', durationDays: 365, listed: true, purchaseCount: 4 }),
      plan({ id: '2', name: '在卖的', listed: true }),
      plan({ id: '3', name: '草稿', rating: 'TEEN', durationDays: null })
    ])
    api.deletePassPlan.mockResolvedValue(undefined)
    const wrapper = mount(PassPlansPage, { global })
    await flushPromises()

    const table = wrapper.get('[data-testid="admin-content-pass-plans-table"]')
    expect(table.text()).toContain('成人年卡')
    expect(table.text()).toContain('365 天')
    expect(table.text()).not.toContain('仅限成人')
    expect(table.text()).toContain('500 积分')
    expect(table.text()).not.toContain('请先下架后再删除')
    expect(table.text()).not.toContain('已有购买记录，仅支持下架')
    expect(wrapper.get('[data-testid="admin-content-pass-plans-delete-1"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="admin-content-pass-plans-delete-1"]').attributes('title')).toBe('已有购买记录，仅支持下架')
    expect(wrapper.get('[data-testid="admin-content-pass-plans-delete-2"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="admin-content-pass-plans-delete-2"]').attributes('title')).toBe('请先下架后再删除')
    expect(wrapper.get('[data-testid="admin-content-pass-plans-delete-3"]').attributes('disabled')).toBeUndefined()

    await wrapper.get('[data-testid="admin-content-pass-plans-delete-3"]').trigger('click')
    expect(wrapper.get('[data-testid="admin-content-pass-plans-delete-dialog"]').text()).toContain('确定删除套餐「草稿」')
    await wrapper.get('[data-testid="admin-content-pass-plans-delete-confirm"]').trigger('click')
    await flushPromises()

    expect(api.deletePassPlan).toHaveBeenCalledWith('3', expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('已删除「草稿」')
    expect(api.fetchPassPlans).toHaveBeenCalledTimes(2)
  })

  it('defers mounting AdminContentPassPlanDialog until create or edit is clicked', async () => {
    api.fetchPassPlans.mockResolvedValue([plan({ id: '1', name: '成人年卡', durationDays: 365 })])
    const wrapper = mount(PassPlansPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="admin-content-pass-plan-dialog"]').exists()).toBe(false)

    await wrapper.get('[data-testid="admin-content-pass-plans-create"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.find('[data-testid="admin-content-pass-plan-dialog"]').exists()).toBe(true)
  })

  it('lazy-loads AdminContentPassPlanDialog via defineAsyncComponent and latches mounting with v-if', () => {
    const source = readFileSync(resolve(process.cwd(), 'app/components/admin/operations/AdminPassPlansPanel.vue'), 'utf8')
    expect(source).not.toMatch(/import\s+AdminContentPassPlanDialog\s+from\s+['"]\.\.\/AdminContentPassPlanDialog\.vue['"]/)
    expect(source).toContain('defineAsyncComponent(() => import(\'../AdminContentPassPlanDialog.vue\'))')
    expect(source).toContain('v-if="dialogMounted"')
  })
})
