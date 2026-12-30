import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import SearchPage from '../../app/pages/search.vue'
import GameCard from '../../app/components/content/cards/GameCard.vue'
import { searchHistoryStorageKey } from '../../app/composables/search/useSearchHistory'
import type { SearchOverviewCounts, SearchPage as SearchPageDTO, SearchResultRequest, SearchUser, SearchTopicItem, TrendingTerm } from '../../app/features/discovery/api/search'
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
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

function resultPage<T>(content: T[], total = content.length, number = 0): SearchPageDTO<T> {
  return { content, totalElements: total, totalPages: Math.ceil(total / 20), number, size: 20, first: number === 0, last: (number + 1) * 20 >= total }
}

function videoContent(id: number | string): ContentSummary {
  return {
    id: String(id),
    authorId: String(id),
    authorNickname: `作者 ${id}`,
    authorAvatar: null,
    title: `视频 ${id}`,
    summary: null,
    coverUrl: `/covers/v${id}.jpg`,
    type: 'VIDEO',
    rating: 'GENERAL',
    tags: [],
    viewCount: 100,
    likeCount: 10,
    createdAt: '2026-05-01T12:00:00',
    updatedAt: '2026-05-02T12:00:00'
  }
}

function novelContent(id: number | string): ContentSummary {
  return { ...videoContent(id), title: `小说 ${id}`, type: 'LITERATURE', coverUrl: null }
}

function userItem(id: number | string): SearchUser {
  return { id: String(id), nickname: `用户${id}`, username: `u${id}`, avatar: null, bio: null, level: 1 }
}

describe('SearchPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    window.localStorage.clear()
    trendingTermsMock.mockReset()
    trendingTermsMock.mockResolvedValue([])
    searchState.contentPageRef.value = null
    searchState.userPageRef.value = null
    searchState.topicPageRef.value = null
    searchState.overviewRef.value = null
    searchState.pending.value = false
    searchState.error.value = null
    searchState.loaded.value = true
    searchState.loadByType.mockClear()
    searchState.loadOverview.mockClear()
    searchState.reset.mockClear()
  })

  it('renders empty keyword state when q is missing', async () => {
    setMockRoute({ path: '/search', query: {} })
    const wrapper = mount(SearchPage, { global })
    await nextTick()
    expect(wrapper.get('[data-testid="empty-state"]')).toBeTruthy()
    expect(wrapper.text()).toContain('请在顶部搜索框输入关键词')
  })

  it('loads an exact tag without a keyword and keeps it when switching article types', async () => {
    setMockRoute({ path: '/search', query: { tag: 'C++ & MLP', tab: 'user' } })
    searchState.contentPageRef.value = resultPage([videoContent(1)])
    const wrapper = mount(SearchPage, { global })
    await nextTick()
    expect(searchState.loadByType).toHaveBeenCalledWith({ keyword: '', tag: 'C++ & MLP', type: 'ALL', page: 1, size: 20 })
    expect(searchState.loadOverview).toHaveBeenCalledWith('')
    expect(wrapper.get('[data-testid="search-tag-filter"]').text()).toContain('C++ & MLP')
    expect(wrapper.find('[data-testid="search-tab-user"]').exists()).toBe(false)
    await wrapper.get('[data-testid="search-tab-music"]').trigger('click')
    expect(useRouter().push).toHaveBeenCalledWith({ path: '/search', query: { q: undefined, tag: 'C++ & MLP', tab: 'music' } })
    wrapper.unmount()
  })

  it('renders all five article cards in one feed in backend order with their specific metadata', async () => {
    setMockRoute({ path: '/search', query: { q: 'rain' } })
    searchState.contentPageRef.value = resultPage<ContentSummary>([
      { ...videoContent(1), preview: { kind: 'VIDEO', durationMs: 125000 } },
      { ...novelContent(2), preview: { kind: 'LITERATURE', wordCount: 4200, readingMinutes: 21 } },
      { ...videoContent(3), type: 'MUSIC', preview: { kind: 'MUSIC', artist: '歌手', album: '专辑', durationMs: 185000 } },
      { ...videoContent(4), type: 'GAME', preview: { kind: 'GAME', engine: 'Unity' } },
      { ...videoContent(5), type: 'GALLERY', coverWidth: 600, coverHeight: 900, preview: { kind: 'GALLERY', layoutStyle: 'GRID', aspectRatio: '4:5' } }
    ], 42)

    const wrapper = mount(SearchPage, { global })
    await nextTick()
    await nextTick()

    expect(searchState.loadByType).toHaveBeenCalledWith({ keyword: 'rain', type: 'ALL', page: 1, size: 20 })
    expect(searchState.loadOverview).toHaveBeenCalledWith('rain')
    const feed = wrapper.get('[data-testid="search-content-feed"]')
    expect(feed.findAll('[data-testid="mixed-content-card"] a').map(card => card.attributes('href')))
      .toEqual(['/video/1', '/literature/2', '/music/3', '/games/4', '/gallery/5'])
    expect(feed.get('[data-testid="video-card"]').text()).toContain('02:05')
    expect(feed.get('[data-testid="literature-book-card"]').text()).toContain('4200字')
    expect(feed.get('[data-testid="literature-book-card"]').text()).toContain('21 分钟')
    expect(feed.get('[data-testid="music-mini-card-author"]').text()).toBe('作者 3')
    expect(feed.find('[data-testid="music-mini-card-stats"]').exists()).toBe(true)
    expect(feed.get('[data-testid="music-mini-card-duration"]').text()).toBe('03:05')
    expect(wrapper.getComponent(GameCard).props('data').engine).toBe('Unity')
    expect(feed.find('[data-testid="gallery-card"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid^="search-overview-"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="search-pagination"]').exists()).toBe(true)
  })

  it('shows novels found by their work or chapter text, and lists them on their own tab', async () => {
    setMockRoute({ path: '/search', query: { q: 'rain' } })
    searchState.contentPageRef.value = resultPage([novelContent(3)])

    const wrapper = mount(SearchPage, { global })
    await nextTick()
    await nextTick()

    const section = wrapper.get('[data-testid="search-content-feed"]')
    expect(section.get('[data-testid="literature-book-card-link"]').attributes('href')).toBe('/literature/3')
    expect(section.text()).toContain('小说 3')
    // 搜索卡片不带字数与时长，书卡上不能凭空显示「1 分钟」
    expect(section.text()).not.toContain('分钟')
    await wrapper.get('[data-testid="search-tab-literature"]').trigger('click')
    expect(useRouter().push).toHaveBeenCalledWith({ path: '/search', query: { q: 'rain', tab: 'literature' } })
  })

  it('searches novels page by page on the literature tab', async () => {
    setMockRoute({ path: '/search', query: { q: 'rain', tab: 'literature' } })
    searchState.contentPageRef.value = {
      content: [novelContent(3), novelContent(4)], totalElements: 2, totalPages: 1, number: 0, size: 20, first: true, last: true
    }

    const wrapper = mount(SearchPage, { global })
    await nextTick()
    await nextTick()

    expect(searchState.loadByType).toHaveBeenCalledWith({ keyword: 'rain', type: 'LITERATURE', page: 1, size: 20 })
    expect(wrapper.get('[data-testid="search-literature-list"]').findAll('[data-testid="literature-book-card"]')).toHaveLength(2)
  })

  it('paginates the mixed feed and resets the page when switching categories', async () => {
    setMockRoute({ path: '/search', query: { q: 'rain', page: '2' } })
    searchState.contentPageRef.value = resultPage([videoContent(21)], 42, 1)

    const wrapper = mount(SearchPage, { global })
    await nextTick()
    await nextTick()

    expect(searchState.loadByType).toHaveBeenCalledWith({ keyword: 'rain', type: 'ALL', page: 2, size: 20 })
    await wrapper.get('[data-testid="search-pagination-next"]').trigger('click')
    expect(useRouter().push).toHaveBeenCalledWith({ path: '/search', query: { q: 'rain', tab: undefined, page: '3' } })
    await wrapper.get('[data-testid="search-tab-video"]').trigger('click')

    const router = useRouter()
    expect(router.push).toHaveBeenCalledWith({ path: '/search', query: { q: 'rain', tab: 'video' } })
  })

  it('loads vertical content page when route specifies tab=video', async () => {
    setMockRoute({ path: '/search', query: { q: 'rain', tab: 'video', page: '2' } })
    searchState.contentPageRef.value = {
      content: [videoContent(1), videoContent(2)],
      totalElements: 50,
      totalPages: 3,
      number: 1,
      size: 20,
      first: false,
      last: false
    }

    const wrapper = mount(SearchPage, { global })
    await nextTick()
    await nextTick()

    expect(searchState.loadByType).toHaveBeenCalledWith({
      keyword: 'rain',
      type: 'VIDEO',
      page: 2,
      size: 20
    })
    expect(wrapper.findAll('[data-testid="video-card"]').length).toBe(2)
    const pagination = wrapper.get('[data-testid="search-pagination"]')
    expect(pagination.get('[data-testid="search-pagination-prev"]').attributes('disabled')).toBeUndefined()
    expect(pagination.get('[data-testid="search-pagination-next"]').attributes('disabled')).toBeUndefined()
  })

  it('disables next button when on the last page', async () => {
    setMockRoute({ path: '/search', query: { q: 'rain', tab: 'user', page: '3' } })
    searchState.userPageRef.value = {
      content: [userItem(1)],
      totalElements: 41,
      totalPages: 3,
      number: 2,
      size: 20,
      first: false,
      last: true
    }

    const wrapper = mount(SearchPage, { global })
    await nextTick()
    await nextTick()

    const next = wrapper.get('[data-testid="search-pagination-next"]')
    expect(next.attributes('disabled')).toBeDefined()
  })

  it('shows search empty state when the mixed result page is empty', async () => {
    setMockRoute({ path: '/search', query: { q: 'unknown' } })
    searchState.contentPageRef.value = resultPage([])

    const wrapper = mount(SearchPage, { global })
    await nextTick()
    await nextTick()

    expect(wrapper.text()).toContain('没有找到相关结果')
  })

  it('marks the active tab according to the route query', async () => {
    setMockRoute({ path: '/search', query: { q: 'rain', tab: 'gallery' } })
    searchState.contentPageRef.value = {
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 20,
      first: true,
      last: true
    }
    const wrapper = mount(SearchPage, { global })
    await nextTick()
    await nextTick()

    expect(wrapper.get('[data-testid="search-tab-gallery"]').attributes('data-active')).toBe('true')
    expect(wrapper.get('[data-testid="search-tab-all"]').attributes('data-active')).toBe('false')
    expect(wrapper.get('[data-testid="search-tab-gallery"]').classes()).toEqual(expect.arrayContaining([
      'dark:bg-blue-300',
      'dark:text-[var(--md-sys-color-on-primary)]',
      'dark:hover:bg-blue-200',
      'dark:hover:text-[var(--md-sys-color-on-primary-container)]'
    ]))
  })

  it('restores sort, publishedWithin, tags, and excludeTags from URL query on mount', async () => {
    setMockRoute({
      path: '/search',
      query: {
        q: 'mlp',
        tab: 'literature',
        sort: 'POPULAR',
        publishedWithin: 'MONTH',
        tags: 'Twilight,Rainbow',
        excludeTags: 'spoiler'
      }
    })
    searchState.contentPageRef.value = resultPage([novelContent(1)])
    const wrapper = mount(SearchPage, { global })
    await nextTick()

    expect(searchState.loadByType).toHaveBeenCalledWith({
      keyword: 'mlp',
      tags: ['Twilight', 'Rainbow'],
      excludeTags: ['spoiler'],
      sort: 'POPULAR',
      publishedWithin: 'MONTH',
      type: 'LITERATURE',
      page: 1,
      size: 20
    })
    expect(wrapper.get('[data-testid="search-sort-POPULAR"]').attributes('data-active')).toBe('true')
    expect(wrapper.get('[data-testid="search-published-MONTH"]').attributes('data-active')).toBe('true')
    expect(wrapper.findAll('[data-testid="search-tag-chip-include"]').map(el => el.text())).toEqual(['Twilight', 'Rainbow'])
    expect(wrapper.findAll('[data-testid="search-tag-chip-exclude"]').map(el => el.text())).toEqual(['-spoiler'])
    wrapper.unmount()
  })

  it('migrates legacy ?tag=foo into tags when adding another tag and resets page to 1', async () => {
    setMockRoute({ path: '/search', query: { tag: 'foo', page: '3' } })
    searchState.contentPageRef.value = resultPage([videoContent(1)], 80, 2)
    const wrapper = mount(SearchPage, { global })
    await nextTick()

    // Tags-only search defaults to NEWEST sort in UI
    expect(wrapper.get('[data-testid="search-sort-NEWEST"]').attributes('data-active')).toBe('true')

    const input = wrapper.get('[data-testid="search-tag-input"]')
    await input.setValue('bar')
    await wrapper.get('[data-testid="search-tag-add-include"]').trigger('submit')

    expect(useRouter().push).toHaveBeenCalledWith({
      path: '/search',
      query: { q: undefined, tab: undefined, tags: 'foo,bar' }
    })
    wrapper.unmount()
  })

  it('syncs sort, publish window, and excluded tags to URL query and resets pagination to page 1', async () => {
    setMockRoute({ path: '/search', query: { q: 'rain', tab: 'video', page: '2' } })
    searchState.contentPageRef.value = resultPage([videoContent(1)], 60, 1)
    const wrapper = mount(SearchPage, { global })
    await nextTick()

    await wrapper.get('[data-testid="search-sort-POPULAR"]').trigger('click')
    expect(useRouter().push).toHaveBeenLastCalledWith({
      path: '/search',
      query: { q: 'rain', tab: 'video', sort: 'POPULAR' }
    })

    await wrapper.get('[data-testid="search-published-WEEK"]').trigger('click')
    expect(useRouter().push).toHaveBeenLastCalledWith({
      path: '/search',
      query: { q: 'rain', tab: 'video', publishedWithin: 'WEEK' }
    })

    await wrapper.get('[data-testid="search-tag-input"]').setValue('spoiler')
    await wrapper.get('[data-testid="search-tag-add-exclude"]').trigger('click')
    expect(useRouter().push).toHaveBeenLastCalledWith({
      path: '/search',
      query: { q: 'rain', tab: 'video', excludeTags: 'spoiler' }
    })
    wrapper.unmount()
  })

  it('enforces max 10 tags per group and 60-character tag length limit in UI', async () => {
    const tenTags = Array.from({ length: 10 }, (_, idx) => `t${idx + 1}`).join(',')
    setMockRoute({ path: '/search', query: { q: 'rain', tags: tenTags } })
    searchState.contentPageRef.value = resultPage([videoContent(1)])
    const wrapper = mount(SearchPage, { global })
    await nextTick()

    const input = wrapper.get('[data-testid="search-tag-input"]')
    await input.setValue('t11')
    await wrapper.get('[data-testid="search-tag-add-include"]').trigger('submit')
    expect(wrapper.get('[data-testid="search-tag-error"]').text()).toContain('10')
    expect(useRouter().push).not.toHaveBeenCalled()

    await input.setValue('x'.repeat(61))
    await wrapper.get('[data-testid="search-tag-add-exclude"]').trigger('click')
    expect(wrapper.get('[data-testid="search-tag-error"]').text()).toContain('60')
    expect(useRouter().push).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('hides content-only sort, publish-time, and tag controls on topic and user tabs', async () => {
    setMockRoute({ path: '/search', query: { q: 'rain', tab: 'topic' } })
    searchState.topicPageRef.value = resultPage([])
    const topicWrapper = mount(SearchPage, { global })
    await nextTick()

    expect(topicWrapper.find('[data-testid="search-content-filters"]').exists()).toBe(false)
    expect(topicWrapper.find('[data-testid="search-sort-bar"]').exists()).toBe(false)
    expect(topicWrapper.find('[data-testid="search-published-within"]').exists()).toBe(false)
    expect(topicWrapper.find('[data-testid="search-tag-controls"]').exists()).toBe(false)
    topicWrapper.unmount()

    setMockRoute({ path: '/search', query: { q: 'rain', tab: 'user' } })
    searchState.userPageRef.value = resultPage([userItem(1)])
    const userWrapper = mount(SearchPage, { global })
    await nextTick()

    expect(userWrapper.find('[data-testid="search-content-filters"]').exists()).toBe(false)
    expect(searchState.loadByType).toHaveBeenLastCalledWith({
      keyword: 'rain',
      type: 'USER',
      page: 1,
      size: 20
    })
    userWrapper.unmount()
  })

  it('displays recent searches and clickable trending term chips on empty search state', async () => {
    setMockRoute({ path: '/search', query: {} })
    window.localStorage.setItem(searchHistoryStorageKey('content'), JSON.stringify(['旧词一', '旧词二']))
    trendingTermsMock.mockResolvedValue([
      { term: '热门动画', tagId: '101', count: 30, score: 20 },
      { term: '原声音乐', tagId: '102', count: 15, score: 12 }
    ])

    const wrapper = mount(SearchPage, { global })
    await Promise.resolve()
    await Promise.resolve()
    await nextTick()

    expect(wrapper.find('[data-testid="search-empty-recent"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="search-empty-recent-item"]').map(el => el.text())).toEqual(['旧词一', '旧词二'])
    expect(wrapper.findAll('[data-testid="search-empty-trending-item"]').map(el => el.text())).toEqual(['1热门动画', '2原声音乐'])

    await wrapper.findAll('[data-testid="search-empty-trending-item"]')[0]!.trigger('click')
    expect(useRouter().push).toHaveBeenCalledWith({ path: '/search', query: { q: '热门动画' } })
    expect(JSON.parse(window.localStorage.getItem(searchHistoryStorageKey('content')) ?? '[]')[0]).toBe('热门动画')
    wrapper.unmount()
  })

  it('supports single delete, clear all, and graceful degradation when trending fails on empty search page', async () => {
    setMockRoute({ path: '/search', query: {} })
    window.localStorage.setItem(searchHistoryStorageKey('content'), JSON.stringify(['记录A', '记录B']))
    trendingTermsMock.mockRejectedValueOnce(new Error('trending failed'))

    const wrapper = mount(SearchPage, { global })
    await Promise.resolve()
    await Promise.resolve()
    await nextTick()

    expect(wrapper.find('[data-testid="search-empty-trending"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="search-empty-recent-item"]').map(el => el.text())).toEqual(['记录A', '记录B'])

    const removeButtons = wrapper.findAll('[data-testid="search-empty-recent-remove"]')
    expect(removeButtons).toHaveLength(2)
    for (const btn of removeButtons) {
      expect(btn.classes()).toContain('size-6')
      expect(btn.classes()).not.toContain('size-5')
    }

    await removeButtons[0]!.trigger('click')
    await nextTick()
    expect(wrapper.findAll('[data-testid="search-empty-recent-item"]').map(el => el.text())).toEqual(['记录B'])

    await wrapper.get('[data-testid="search-empty-history-clear"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-testid="search-empty-recent"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
