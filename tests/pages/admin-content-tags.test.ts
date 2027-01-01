/**
 * 后台「分类与标签·标签与同义词」（/admin/content/tags）与「推荐与搜索」（/admin/recommendation）各司其职测试：
 * - 标签页专注规范标签列表、行内快捷加入/移出兴趣引导、手动合并、直接新增同义词与算法推荐候选采纳/排除；
 * - 推荐与搜索页统一承载推荐指标、新用户冷启动兴趣引导词条排序移除与全文检索引擎（Meilisearch）增量/全量索引同步。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import TagsPage from '../../app/pages/admin/content/tags.vue'
import RecommendationPage from '../../app/pages/admin/operations/discovery.vue'
import SearchField from '../../app/components/ui/SearchField.vue'
import type { AdminContentTag, AdminContentTagPage } from '../../app/features/content/model/tag'

const tagApi = vi.hoisted(() => ({
  fetchAdminContentTags: vi.fn(),
  fetchContentTagAliases: vi.fn(),
  aliasContentTag: vi.fn(),
  addContentTagAliasByName: vi.fn(),
  removeContentTagAlias: vi.fn(),
  fetchContentTagCandidates: vi.fn(),
  excludeContentTagCandidatePair: vi.fn(),
  fetchContentSearchEngineStatus: vi.fn(),
  synchronizeContentSearchIndex: vi.fn()
}))
vi.mock('../../app/features/content/api/tagAdmin', () => tagApi)

const optionApi = vi.hoisted(() => ({ fetchInterestOptions: vi.fn(), saveInterestOptions: vi.fn(), MAX_INTEREST_OPTIONS: 60 }))
vi.mock('../../app/features/recommendation/api/interestOptionAdmin', () => optionApi)

const metricsApi = vi.hoisted(() => ({
  fetchRecommendationMetrics: vi.fn(async () => ({
    from: '2026-12-01',
    to: '2026-12-14',
    totals: [],
    days: []
  }))
}))
vi.mock('../../app/features/recommendation/api/metricsAdmin', () => metricsApi)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

function tag(id: string, name: string, overrides: Partial<AdminContentTag> = {}): AdminContentTag {
  return { id, name, usageCount: 10, canonical: null, aliasCount: 0, ...overrides }
}

function page(items: AdminContentTag[]): AdminContentTagPage {
  return { items, page: 1, totalPages: 1, totalElements: items.length }
}

const PONY = tag('20', '暮光闪闪', { usageCount: 288, aliasCount: 1 })
const TWILIGHT = tag('21', '紫悦', { usageCount: 0, canonical: { id: '20', name: '暮光闪闪' } })
const FUNNY = tag('30', '搞笑', { usageCount: 120 })

describe('AdminContentTagsPage & RecommendationPage functional cohesion', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of [...Object.values(tagApi), optionApi.fetchInterestOptions, optionApi.saveInterestOptions, metricsApi.fetchRecommendationMetrics]) {
      mock.mockReset()
    }
    for (const spy of Object.values(feedback)) spy.mockClear()
    tagApi.fetchAdminContentTags.mockResolvedValue(page([PONY, TWILIGHT, FUNNY]))
    tagApi.fetchContentTagCandidates.mockResolvedValue([])
    tagApi.fetchContentSearchEngineStatus.mockResolvedValue({
      activeEngine: 'MEILISEARCH',
      meilisearchConfigured: true,
      meilisearchHealthy: true,
      indexReady: true,
      indexedDocuments: 512,
      activeSynonymGroups: 6,
      lastSyncedAt: '2026-12-14T08:00:00Z'
    })
    metricsApi.fetchRecommendationMetrics.mockResolvedValue({
      from: '2026-12-01',
      to: '2026-12-14',
      totals: [],
      days: []
    })
    optionApi.fetchInterestOptions.mockResolvedValue([{ id: '20', name: '暮光闪闪' }])
    optionApi.saveInterestOptions.mockImplementation(async (ids: string[]) => ids.map(id => ({ id, name: id === '20' ? '暮光闪闪' : '搞笑' })))
  })

  it('lists tags with their synonym state and toggles onboarding membership inline without duplicating the search engine card', async () => {
    const wrapper = mount(TagsPage, { global })
    await flushPromises()

    expect(tagApi.fetchAdminContentTags).toHaveBeenCalledWith({ keyword: '', filter: 'ALL', page: 1, size: 20 }, expect.anything())
    expect(wrapper.find('[data-testid="admin-search-engine-mode"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-tags-goto-recommendation"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('同义词 → 暮光闪闪')
    expect(wrapper.get('[data-testid="admin-content-tag-aliases-20"]').text()).toBe('1 个同义词')
    expect(wrapper.find('[data-testid="admin-content-tag-unalias-21"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-content-tag-merge-21"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-content-tag-add-alias-21"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-content-tag-option-21"]').exists()).toBe(false)

    await wrapper.get('[data-testid="admin-content-tag-option-30"]').trigger('click')
    await flushPromises()
    expect(optionApi.saveInterestOptions).toHaveBeenLastCalledWith(['20', '30'], expect.anything())
  })

  it('manages onboarding interest option ordering, rollback, and search engine index sync on RecommendationPage', async () => {
    tagApi.synchronizeContentSearchIndex.mockResolvedValue({
      activeEngine: 'MEILISEARCH',
      meilisearchConfigured: true,
      meilisearchHealthy: true,
      indexReady: true,
      indexedDocuments: 520,
      activeSynonymGroups: 7,
      lastSyncedAt: '2026-12-14T08:05:00Z'
    })

    const wrapper = mount(RecommendationPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-discovery-section-switch-interests"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.find('[data-testid="admin-interest-option-20"]').exists()).toBe(true)

    optionApi.saveInterestOptions.mockRejectedValueOnce(new Error('offline'))
    await wrapper.get('[data-testid="admin-interest-option-remove-20"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="admin-interest-option-20"]').exists()).toBe(true)
    expect(feedback.error).toHaveBeenCalled()

    await wrapper.get('[data-testid="admin-interest-option-remove-20"]').trigger('click')
    await flushPromises()
    expect(optionApi.saveInterestOptions).toHaveBeenLastCalledWith([], expect.anything())

    await wrapper.get('[data-testid="admin-discovery-section-switch-searchEngine"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.get('[data-testid="admin-search-engine-mode"]').text()).toContain('Meilisearch')

    await wrapper.get('[data-testid="admin-search-sync-delta"]').trigger('click')
    await flushPromises()
    expect(tagApi.synchronizeContentSearchIndex).toHaveBeenCalledWith(false, expect.anything())
  })

  it('merges only into a canonical tag, spells out the consequence, then reloads lists', async () => {
    tagApi.aliasContentTag.mockResolvedValue({ alias: { id: '30', name: '搞笑' }, canonical: { id: '20', name: '暮光闪闪' }, movedArticles: 120 })
    const wrapper = mount(TagsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-content-tag-merge-30"]').trigger('click')
    const search = wrapper.findAllComponents(SearchField).at(-1)!
    search.vm.$emit('search', '暮光')
    await flushPromises()

    expect(wrapper.find('[data-testid="admin-tag-merge-candidate-20"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-tag-merge-candidate-21"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-tag-merge-candidate-30"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="admin-tag-merge-confirm"]').attributes('disabled')).toBeDefined()

    await wrapper.get('[data-testid="admin-tag-merge-candidate-20"]').trigger('click')
    expect(wrapper.get('[data-testid="admin-tag-merge-consequence"]').text()).toContain('带有「搞笑」的 120 部作品将立即替换为「暮光闪闪」')

    await wrapper.get('[data-testid="admin-tag-merge-confirm"]').trigger('click')
    await flushPromises()

    expect(tagApi.aliasContentTag).toHaveBeenCalledWith('30', '20', expect.anything())
    expect(feedback.success).toHaveBeenCalledWith({ title: '已将「搞笑」合并至「暮光闪闪」，共更新 120 部作品' })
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

  it('supports adding a new synonym phrase directly and reviewing algorithmic candidates', async () => {
    tagApi.fetchContentTagCandidates.mockResolvedValue([{
      alias: tag('41', 'Lyra', { usageCount: 12 }),
      canonical: tag('40', '天琴', { usageCount: 85 }),
      reasonCode: 'DOMAIN_LEXICON',
      confidencePercent: 94,
      sharedArticles: 5
    }])
    tagApi.addContentTagAliasByName.mockResolvedValue({
      alias: { id: '99', name: 'Twilight Sparkle' },
      canonical: { id: '20', name: '暮光闪闪' },
      movedArticles: 0
    })
    tagApi.excludeContentTagCandidatePair.mockResolvedValue(undefined)

    const wrapper = mount(TagsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-content-tags-tab-candidates"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="admin-tag-candidate-41-40"]').exists()).toBe(true)
    await wrapper.get('[data-testid="admin-tag-candidate-dismiss-41-40"]').trigger('click')
    await flushPromises()
    expect(tagApi.excludeContentTagCandidatePair).toHaveBeenCalledWith('41', '40', expect.anything())

    await wrapper.get('[data-testid="admin-content-tags-tab-all"]').trigger('click')
    await flushPromises()

    await wrapper.get('[data-testid="admin-content-tag-add-alias-20"]').trigger('click')
    const input = wrapper.get('[data-testid="admin-tag-add-alias-input"]')
    await input.setValue('Twilight Sparkle')
    await wrapper.get('[data-testid="admin-tag-add-alias-confirm"]').trigger('click')
    await flushPromises()
    expect(tagApi.addContentTagAliasByName).toHaveBeenCalledWith('20', 'Twilight Sparkle', expect.anything())
  })
})
