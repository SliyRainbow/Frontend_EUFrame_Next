import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { resetNuxtImportMocks, setMockRoute, useI18n, useRouter } from '#imports'
import ContentDetailLayout from '../../app/components/content/detail/ContentDetailLayout.vue'
import AccountShell from '../../app/components/account/AccountShell.vue'
import DocumentationReader from '../../app/components/documentation/DocumentationReader.vue'
import SearchPage from '../../app/pages/search.vue'
import type { SearchOverviewCounts, SearchPage as SearchPageDTO, SearchResultRequest, SearchTopicItem, SearchUser, TrendingTerm } from '../../app/features/discovery/api/search'
import type { ContentSummary } from '../../app/features/content/model/summary'

const searchState = vi.hoisted(() => ({
  pending: { value: false },
  loaded: { value: true },
  error: { value: null as unknown },
  contentPageRef: { value: null as SearchPageDTO<ContentSummary> | null },
  userPageRef: { value: null as SearchPageDTO<SearchUser> | null },
  topicPageRef: { value: null as SearchPageDTO<SearchTopicItem> | null },
  overviewRef: { value: null as SearchOverviewCounts | null },
  loadByType: vi.fn(async (_req: SearchResultRequest) => {}),
  loadOverview: vi.fn(async (_keyword: string) => {}),
  reset: vi.fn()
}))

const trendingTermsMock = vi.hoisted(() => vi.fn(async (_limit?: number): Promise<TrendingTerm[]> => []))

vi.mock('../../app/composables/user/useCurrentUserProfile', async () => {
  const { ref } = await import('vue')
  return { useCurrentUserProfile: () => ({ profile: ref(null) }) }
})

vi.mock('../../app/features/discovery/api/search', async () => {
  const actual = await vi.importActual<typeof import('../../app/features/discovery/api/search')>('../../app/features/discovery/api/search')
  return { ...actual, fetchTrendingTerms: trendingTermsMock }
})

vi.mock('../../app/composables/search/useSearch', async () => {
  const actual = await vi.importActual<typeof import('../../app/composables/search/useSearch')>('../../app/composables/search/useSearch')
  return {
    ...actual,
    useSearchResults: () => ({
      contentPage: searchState.contentPageRef,
      userPage: searchState.userPageRef,
      topicPage: searchState.topicPageRef,
      overview: searchState.overviewRef,
      pending: searchState.pending,
      loaded: searchState.loaded,
      error: searchState.error,
      loadByType: searchState.loadByType,
      loadOverview: searchState.loadOverview,
      reset: searchState.reset
    })
  }
})

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    AccountHero: true,
    AccountStatsCard: true,
    DocumentationMobileSheet: true
  }
}

describe('Landmark semantics and search tablist accessibility', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    searchState.contentPageRef.value = null
    searchState.userPageRef.value = null
    searchState.topicPageRef.value = null
    searchState.overviewRef.value = null
    searchState.pending.value = false
    searchState.loaded.value = true
    searchState.error.value = null
    searchState.loadByType.mockClear()
    searchState.loadOverview.mockClear()
    searchState.reset.mockClear()
    trendingTermsMock.mockReset()
    trendingTermsMock.mockResolvedValue([])
  })

  it('ContentDetailLayout removes nested <main> and gives distinct localized labels to both <aside> landmarks', async () => {
    const i18n = useI18n()
    const wrapper = mount(ContentDetailLayout, {
      props: {
        pageTestId: 'detail-page',
        mainTestId: 'detail-main',
        sidebarTestId: 'detail-sidebar'
      },
      slots: {
        actions: '<button type="button">Like</button>',
        default: '<article>Body</article>',
        sidebar: '<section>Sidebar</section>'
      },
      global
    })

    expect(wrapper.find('main').exists()).toBe(false)
    expect(wrapper.get('[data-testid="detail-main"]').element.tagName).toBe('DIV')

    const zhAsides = wrapper.findAll('aside').map(el => el.attributes('aria-label'))
    expect(zhAsides).toEqual(['互动操作', '相关信息与推荐'])
    expect(new Set(zhAsides).size).toBe(2)

    await i18n.setLocale('en-US')
    await nextTick()

    const enAsides = wrapper.findAll('aside').map(el => el.attributes('aria-label'))
    expect(enAsides).toEqual(['Content actions', 'Related information'])
    expect(new Set(enAsides).size).toBe(2)
    wrapper.unmount()
  })

  it('AccountShell removes nested <main> and distinguishes its <aside> label from the inner <nav>', async () => {
    setMockRoute({ path: '/account/security' })
    const i18n = useI18n()
    const wrapper = mount(AccountShell, { global })

    expect(wrapper.find('main').exists()).toBe(false)
    const asideLabelZh = wrapper.get('aside').attributes('aria-label')
    const menuNavLabelZh = wrapper.get('[data-testid="account-menu"]').attributes('aria-label')
    expect(asideLabelZh).toBe('账号概览与导航')
    expect(menuNavLabelZh).toBeTruthy()
    expect(asideLabelZh).not.toBe(menuNavLabelZh)

    await i18n.setLocale('en-US')
    await nextTick()
    expect(wrapper.get('aside').attributes('aria-label')).toBe('Account overview and navigation')
    wrapper.unmount()
  })

  it('DocumentationReader differentiates category nav, guide pagination, and outline nav without redundant aside wrappers', async () => {
    const i18n = useI18n()
    const wrapper = mount(DocumentationReader, {
      props: {
        document: {
          id: 'doc-2',
          slug: 'getting-started',
          title: 'Getting Started',
          summary: 'Intro guide',
          bodyHtml: '<h2 id="install">Install</h2><p>Step 1</p><h2 id="usage">Usage</h2><p>Step 2</p>',
          categoryId: 'cat-1',
          categoryTitle: 'Guides',
          position: 1,
          status: 'PUBLISHED',
          version: 1,
          publishedAt: '2026-05-01T12:00:00',
          updatedAt: '2026-05-01T12:00:00'
        },
        related: [
          { id: 'doc-1', slug: 'intro', title: 'Intro', summary: '', categoryId: 'cat-1', categoryTitle: 'Guides', position: 0, status: 'PUBLISHED', version: 1, updatedAt: '2026-05-01T12:00:00' },
          { id: 'doc-2', slug: 'getting-started', title: 'Getting Started', summary: '', categoryId: 'cat-1', categoryTitle: 'Guides', position: 1, status: 'PUBLISHED', version: 1, updatedAt: '2026-05-01T12:00:00' },
          { id: 'doc-3', slug: 'advanced', title: 'Advanced', summary: '', categoryId: 'cat-1', categoryTitle: 'Guides', position: 2, status: 'PUBLISHED', version: 1, updatedAt: '2026-05-01T12:00:00' }
        ]
      },
      global
    })

    await nextTick()
    await nextTick()

    expect(wrapper.find('main').exists()).toBe(false)
    expect(wrapper.findAll('aside')).toHaveLength(0)

    const navLabelsZh = wrapper.findAll('nav').map(el => el.attributes('aria-label'))
    expect(navLabelsZh).toEqual(['Guides', '文档翻页', '本页目录'])
    expect(new Set(navLabelsZh).size).toBe(3)

    await i18n.setLocale('en-US')
    await nextTick()
    const navLabelsEn = wrapper.findAll('nav').map(el => el.attributes('aria-label'))
    expect(navLabelsEn).toEqual(['Guides', 'Guide pagination', 'On this page'])
    expect(new Set(navLabelsEn).size).toBe(3)
    wrapper.unmount()
  })

  it('SearchPage exposes WAI-ARIA tablist semantics, keyboard navigation, and labeled pagination', async () => {
    setMockRoute({ path: '/search', query: { q: 'rain', tab: 'all' } })
    searchState.contentPageRef.value = {
      content: [],
      totalElements: 42,
      totalPages: 3,
      number: 0,
      size: 20,
      first: true,
      last: false
    }

    const i18n = useI18n()
    const wrapper = mount(SearchPage, { global })
    await nextTick()
    await nextTick()

    const tablist = wrapper.get('[data-testid="search-tabs"]')
    expect(tablist.attributes('role')).toBe('tablist')
    expect(tablist.attributes('aria-label')).toBe('搜索分类')

    const allTab = wrapper.get('[data-testid="search-tab-all"]')
    const videoTab = wrapper.get('[data-testid="search-tab-video"]')
    expect(allTab.attributes('role')).toBe('tab')
    expect(allTab.attributes('aria-selected')).toBe('true')
    expect(allTab.attributes('tabindex')).toBe('0')
    expect(allTab.attributes('aria-controls')).toBe('search-results-panel-all')

    expect(videoTab.attributes('role')).toBe('tab')
    expect(videoTab.attributes('aria-selected')).toBe('false')
    expect(videoTab.attributes('tabindex')).toBe('-1')
    expect(videoTab.attributes('aria-controls')).toBeUndefined()

    const panel = wrapper.get('[role="tabpanel"]')
    expect(panel.attributes('id')).toBe('search-results-panel-all')
    expect(panel.attributes('aria-labelledby')).toBe(allTab.attributes('id'))

    const pagination = wrapper.get('[data-testid="search-pagination"]')
    expect(pagination.attributes('aria-label')).toBe('分页')

    await tablist.trigger('keydown', { key: 'ArrowRight' })
    expect(useRouter().push).toHaveBeenCalledWith({ path: '/search', query: { q: 'rain', tab: 'video' } })

    await i18n.setLocale('en-US')
    await nextTick()
    expect(tablist.attributes('aria-label')).toBe('Search categories')
    expect(pagination.attributes('aria-label')).toBe('Pagination')
    wrapper.unmount()
  })
})
