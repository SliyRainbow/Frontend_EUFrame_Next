/**
 * 后台标签管理页：标签同义词与兴趣引导选项。
 *
 * 钉住：列表与选项各自取回；加入 / 移出引导都是整份替换、顺序不乱；合并对话框只给规范标签当目标、
 * 把后果讲清楚再合并，合并后两份都重取；同义词行只能取消同义词；展开能看到并进来的同义词。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import TagsPage from '../../app/pages/admin/content/tags.vue'
import AdminSearchField from '../../app/components/admin/AdminSearchField.vue'
import type { AdminContentTag, AdminContentTagPage } from '../../app/features/content/model/content-tag'

const tagApi = vi.hoisted(() => ({
  fetchAdminContentTags: vi.fn(),
  fetchContentTagAliases: vi.fn(),
  aliasContentTag: vi.fn(),
  removeContentTagAlias: vi.fn()
}))
vi.mock('../../app/features/content/api/content-tag-admin', () => tagApi)
const optionApi = vi.hoisted(() => ({ fetchInterestOptions: vi.fn(), saveInterestOptions: vi.fn(), MAX_INTEREST_OPTIONS: 60 }))
vi.mock('../../app/features/recommendation/api/interest-option-admin', () => optionApi)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

// Teleport 打桩后对话框内容渲染在 wrapper 内，才能用 data-testid 查询
const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' }, Teleport: true } }

function tag(id: string, name: string, overrides: Partial<AdminContentTag> = {}): AdminContentTag {
  return { id, name, usageCount: 10, canonical: null, aliasCount: 0, ...overrides }
}

function page(items: AdminContentTag[]): AdminContentTagPage {
  return { items, page: 1, totalPages: 1, totalElements: items.length }
}

const PONY = tag('20', '暮光闪闪', { usageCount: 288, aliasCount: 1 })
const TWILIGHT = tag('21', '紫悦', { usageCount: 0, canonical: { id: '20', name: '暮光闪闪' } })
const FUNNY = tag('30', '搞笑', { usageCount: 120 })

describe('AdminContentTagsPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of [...Object.values(tagApi), optionApi.fetchInterestOptions, optionApi.saveInterestOptions]) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    tagApi.fetchAdminContentTags.mockResolvedValue(page([PONY, TWILIGHT, FUNNY]))
    optionApi.fetchInterestOptions.mockResolvedValue([{ id: '20', name: '暮光闪闪' }])
    optionApi.saveInterestOptions.mockImplementation(async (ids: string[]) => ids.map(id => ({ id, name: id === '20' ? '暮光闪闪' : '搞笑' })))
  })

  it('lists tags with their synonym state and marks the onboarding options', async () => {
    const wrapper = mount(TagsPage, { global })
    await flushPromises()

    expect(tagApi.fetchAdminContentTags).toHaveBeenCalledWith({ keyword: '', page: 1, size: 20 }, expect.anything())
    expect(wrapper.text()).toContain('同义词 → 暮光闪闪')
    expect(wrapper.get('[data-testid="admin-content-tag-aliases-20"]').text()).toBe('1 个同义词')
    expect(wrapper.find('[data-testid="admin-interest-option-20"]').exists()).toBe(true)
    // 同义词行只能取消同义词，不能再并或进引导
    expect(wrapper.find('[data-testid="admin-content-tag-unalias-21"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-content-tag-merge-21"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-content-tag-option-21"]').exists()).toBe(false)
  })

  it('adds and removes onboarding options by replacing the whole ordered list', async () => {
    const wrapper = mount(TagsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-content-tag-option-30"]').trigger('click')
    await flushPromises()
    expect(optionApi.saveInterestOptions).toHaveBeenLastCalledWith(['20', '30'], expect.anything())

    await wrapper.get('[data-testid="admin-interest-option-remove-20"]').trigger('click')
    await flushPromises()
    expect(optionApi.saveInterestOptions).toHaveBeenLastCalledWith(['30'], expect.anything())
  })

  it('puts the options back when saving them fails', async () => {
    optionApi.saveInterestOptions.mockRejectedValueOnce(new Error('offline'))
    const wrapper = mount(TagsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-interest-option-remove-20"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="admin-interest-option-20"]').exists()).toBe(true)
    expect(feedback.error).toHaveBeenCalled()
  })

  it('merges only into a canonical tag, spells out the consequence, then reloads both lists', async () => {
    tagApi.aliasContentTag.mockResolvedValue({ alias: { id: '30', name: '搞笑' }, canonical: { id: '20', name: '暮光闪闪' }, movedArticles: 120 })
    const wrapper = mount(TagsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-content-tag-merge-30"]').trigger('click')
    const search = wrapper.findAllComponents(AdminSearchField).at(-1)!
    search.vm.$emit('search', '暮光')
    await flushPromises()

    // 紫悦本身是同义词、搞笑是被合并的那个：都不能当目标
    expect(wrapper.find('[data-testid="admin-tag-merge-candidate-20"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-tag-merge-candidate-21"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-tag-merge-candidate-30"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="admin-tag-merge-confirm"]').attributes('disabled')).toBeDefined()

    await wrapper.get('[data-testid="admin-tag-merge-candidate-20"]').trigger('click')
    expect(wrapper.get('[data-testid="admin-tag-merge-consequence"]').text()).toContain('挂着「搞笑」的 120 部作品会立即改挂「暮光闪闪」')

    await wrapper.get('[data-testid="admin-tag-merge-confirm"]').trigger('click')
    await flushPromises()

    expect(tagApi.aliasContentTag).toHaveBeenCalledWith('30', '20', expect.anything())
    expect(feedback.success).toHaveBeenCalledWith({ title: '已把「搞笑」并入「暮光闪闪」，120 部作品改挂完成' })
    expect(tagApi.fetchAdminContentTags).toHaveBeenCalledTimes(3)
    expect(optionApi.fetchInterestOptions).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="admin-tag-merge-consequence"]').exists()).toBe(false)
  })

  it('removes a synonym and shows the synonyms of a canonical tag on demand', async () => {
    tagApi.fetchContentTagAliases.mockResolvedValue([{ id: '21', name: '紫悦' }, { id: '22', name: 'TS' }])
    tagApi.removeContentTagAlias.mockResolvedValue(undefined)
    const wrapper = mount(TagsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-content-tag-aliases-20"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('紫悦、TS')

    await wrapper.get('[data-testid="admin-content-tag-unalias-21"]').trigger('click')
    await flushPromises()
    expect(tagApi.removeContentTagAlias).toHaveBeenCalledWith('21', expect.anything())
    expect(tagApi.fetchAdminContentTags).toHaveBeenCalledTimes(2)
  })
})
