import { apiProblem } from '../fixtures/api-problem'
/**
 * 商品分类管理页。
 *
 * 钉住四条主线：扁平列表拍平成"顶层 → 子分类"的行序、新建对话框的提交载荷、
 * 删除确认流、以及后端 409（如 slug 冲突）时页面有反馈且不崩。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import CategoriesPage from '../../app/pages/admin/commerce/categories.vue'
import type { AdminProductCategory } from '../../app/features/commerce/model/category'
import { ApiError } from '../../app/services/http'

const api = vi.hoisted(() => ({
  fetchAdminCategories: vi.fn(),
  createCategory: vi.fn(),
  updateCategory: vi.fn(),
  activateCategory: vi.fn(),
  deactivateCategory: vi.fn(),
  deleteCategory: vi.fn()
}))
vi.mock('../../app/features/commerce/api/category-admin', () => api)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

// Teleport 打桩后对话框内容渲染在 wrapper 内，才能用 data-testid 查询
const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' }, Teleport: true } }

function category(overrides: Partial<AdminProductCategory> = {}): AdminProductCategory {
  return {
    id: '1',
    parentId: null,
    slug: 'physical',
    displayName: '实物商品',
    description: null,
    position: 10,
    active: true,
    ...overrides
  }
}

/** 后端给的是全局 position 序的扁平列表：子分类可能排在别的顶层分类前面。 */
function flatList(): AdminProductCategory[] {
  return [
    category({ id: '10', slug: 'decor', displayName: '站点装扮', position: 20 }),
    category({ id: '2', parentId: '1', slug: 'badge', displayName: '徽章', position: 5 }),
    category({ id: '1' })
  ]
}

function setFieldValue(wrapper: ReturnType<typeof mount>, testId: string, value: string) {
  const field = wrapper.get(`[data-testid="${testId}"]`)
  ;(field.element as HTMLElement & { value: string }).value = value
  return field.trigger('input')
}

describe('AdminCommerceCategoriesPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of Object.values(api)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    api.fetchAdminCategories.mockResolvedValue(flatList())
  })

  it('flattens the list into root-then-children rows with an indent marker on children', async () => {
    const wrapper = mount(CategoriesPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="page-header-title"]').text()).toBe('商品分类')

    const editIds = wrapper.findAll('[data-testid^="admin-categories-edit-"]')
      .map((node) => node.attributes('data-testid'))
    // 全局 position 序是 2(5) < 1(10) < 10(20)，但表格必须是 实物商品 → 其子分类徽章 → 站点装扮
    expect(editIds).toEqual([
      'admin-categories-edit-1',
      'admin-categories-edit-2',
      'admin-categories-edit-10'
    ])

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(3)
    // 子分类行的父分类列显示归属名
    expect(rows[1]!.text()).toContain('徽章')
    expect(rows[1]!.text()).toContain('实物商品')
    // 只有子分类行带层级缩进标记
    expect(wrapper.findAll('[name="i-lucide-corner-down-right"]')).toHaveLength(1)
  })

  it('submits the create dialog with a normalized payload and reloads', async () => {
    api.createCategory.mockResolvedValue(category({ id: '11', slug: 'badges' }))
    const wrapper = mount(CategoriesPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-categories-create"]').trigger('click')
    await setFieldValue(wrapper, 'admin-categories-form-slug', 'badges')
    await setFieldValue(wrapper, 'admin-categories-form-name', '徽章')
    await wrapper.get('[data-testid="admin-categories-form-confirm"]').trigger('click')
    await flushPromises()

    expect(api.createCategory).toHaveBeenCalledWith(
      // 空描述与空父分类要归一成 null，而不是把空串发给后端
      expect.objectContaining({ slug: 'badges', displayName: '徽章', description: null, parentId: null }),
      expect.objectContaining({ apiBase: 'http://localhost:8080', signal: expect.any(AbortSignal) })
    )
    expect(feedback.success).toHaveBeenCalledOnce()
    // 成功后重拉列表并关掉对话框
    expect(api.fetchAdminCategories).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="admin-categories-form-dialog"]').exists()).toBe(false)
  })

  it('toggles an active category off via the row action', async () => {
    api.deactivateCategory.mockResolvedValue(category({ active: false }))
    const wrapper = mount(CategoriesPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-categories-toggle-1"]').trigger('click')
    await flushPromises()

    expect(api.deactivateCategory).toHaveBeenCalledWith('1', expect.objectContaining({ apiBase: 'http://localhost:8080', signal: expect.any(AbortSignal) }))
    expect(api.activateCategory).not.toHaveBeenCalled()
    expect(feedback.success).toHaveBeenCalledOnce()
  })

  it('runs the delete confirmation flow against the targeted row', async () => {
    api.deleteCategory.mockResolvedValue(undefined)
    const wrapper = mount(CategoriesPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-categories-delete-10"]').trigger('click')
    // 确认文案要点名目标，并讲清商品只是落回未分类
    const dialog = wrapper.get('[data-testid="admin-categories-delete-dialog"]')
    expect(dialog.text()).toContain('站点装扮')
    expect(dialog.text()).toContain('未分类')

    await wrapper.get('[data-testid="admin-categories-delete-confirm"]').trigger('click')
    await flushPromises()

    expect(api.deleteCategory).toHaveBeenCalledWith('10', expect.objectContaining({ apiBase: 'http://localhost:8080', signal: expect.any(AbortSignal) }))
    expect(feedback.success).toHaveBeenCalledOnce()
    expect(api.fetchAdminCategories).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="admin-categories-delete-dialog"]').exists()).toBe(false)
  })

  it('surfaces backend 409 conflicts as feedback without breaking the page', async () => {
    api.createCategory.mockRejectedValue(
      new ApiError(409, 'slug taken', 'commerce.category.slug_taken', apiProblem(409, 'commerce.category.slug_taken', 'slug taken'))
    )
    const wrapper = mount(CategoriesPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-categories-create"]').trigger('click')
    await setFieldValue(wrapper, 'admin-categories-form-slug', 'physical')
    await setFieldValue(wrapper, 'admin-categories-form-name', '重复标识')
    await wrapper.get('[data-testid="admin-categories-form-confirm"]').trigger('click')
    await flushPromises()

    // 有反馈、不吞错；对话框留着才能原地改完重试
    expect(feedback.error).toHaveBeenCalledOnce()
    expect(feedback.success).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="admin-categories-form-dialog"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-categories-page"]').exists()).toBe(true)
    // 提交态已复位，按钮可以再次点击
    expect(wrapper.get('[data-testid="admin-categories-form-confirm"]').attributes('disabled')).toBeUndefined()
  })
})
