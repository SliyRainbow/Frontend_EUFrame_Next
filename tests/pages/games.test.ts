import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import GamesPage from '../../app/pages/games/index.vue'
import type { ContentFeedItem } from '../../app/features/content/model/content-feed'
import type { ContentTaxonomyCatalog } from '../../app/features/content/api/content-taxonomy'

const feeds = vi.hoisted(() => {
  function makeFeed() {
    return {
      items: { value: [] as ContentFeedItem[] }, pending: { value: false }, error: { value: null as unknown },
      nextCursor: { value: null as string | null }, hasMore: { value: false }, loaded: { value: true },
      loadingMore: { value: false }, refreshing: { value: false },
      loadInitial: vi.fn(), ensureLoaded: vi.fn(), softRefresh: vi.fn(), loadMore: vi.fn(),
      autoLoadExhausted: { value: false }, continueAutoLoad: vi.fn()
    }
  }
  return { homePopular: makeFeed(), latest: makeFeed(), categoryPopular: makeFeed() }
})
// 页面有三个 feed：首页热玩精选（无 category）、最新网格、分类态「本分类热门」货架，按 cacheKey 分流
vi.mock('../../app/composables/content/useContentFeed', () => ({
  useContentFeed: (options: { cacheKey?: string }) => {
    if (options.cacheKey === 'game-feed:category-popular') return feeds.categoryPopular
    if (options.cacheKey === 'game-discovery:popular') return feeds.homePopular
    return feeds.latest
  }
}))

const taxonomyMock = vi.hoisted(() => vi.fn<() => Promise<ContentTaxonomyCatalog>>())
vi.mock('../../app/features/content/api/content-taxonomy', () => ({ fetchContentTaxonomy: taxonomyMock }))

function catalog(): ContentTaxonomyCatalog {
  return {
    dimensions: [{
      id: '4', articleType: 'GAME', key: 'genre', nameZh: '类型', nameEn: 'Genre',
      description: null, selectionMode: 'MULTI', active: true, position: 0,
      terms: [
        { id: '40', dimensionId: '4', key: 'rpg', nameZh: '角色扮演', nameEn: 'RPG', description: null, parentId: null, active: true, position: 0 },
        { id: '41', dimensionId: '4', key: 'visual-novels', nameZh: '视觉小说', nameEn: 'Visual Novels', description: null, parentId: null, active: true, position: 1 },
        { id: '42', dimensionId: '4', key: 'casual-arcade', nameZh: '休闲街机', nameEn: 'Arcade', description: null, parentId: null, active: true, position: 2 }
      ]
    }]
  }
}

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    InfiniteScrollSentinel: { template: '<div data-testid="infinite-scroll-sentinel" />' }
  }
}

function content(id: number): ContentFeedItem {
  return {
    id, authorId: id, title: `后端游戏 ${id}`, coverUrl: `/game-${id}.jpg`, summary: `简介 ${id}`,
    type: 'GAME', viewCount: id * 10, likeCount: id, commentCount: 0, favoriteCount: 0,
    createdAt: '2026-05-10T08:30:00', authorNickname: `开发者 ${id}`, authorAvatar: null,
    tags: ['冒险', '独立'], preview: { kind: 'GAME', engine: 'Unity' }
  }
}

describe('GamesPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    taxonomyMock.mockReset().mockResolvedValue(catalog())
    for (const feed of Object.values(feeds)) {
      feed.items.value = Array.from({ length: 8 }, (_, index) => content(index + 1))
      feed.pending.value = false
      feed.error.value = null
      feed.nextCursor.value = null
      feed.hasMore.value = false
      feed.loaded.value = true
      feed.loadingMore.value = false
      feed.loadInitial.mockClear()
      feed.ensureLoaded.mockClear()
      feed.loadMore.mockClear()
    }
  })

  it('renders a Steam-style featured showcase with selectable game thumbnails', () => {
    const wrapper = mount(GamesPage, { global })
    expect(wrapper.find('[data-testid="page-header-title"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="channel-tabs"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="games-showcase"]').text()).toContain('热玩精选')
    expect(wrapper.find('[data-testid="games-popular-shelf"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="game-feature-showcase"]')).toHaveLength(1)
    expect(wrapper.findAll('[data-testid="game-showcase-thumbnail"]')).toHaveLength(4)
    expect(wrapper.find('[data-testid="games-showcase"] [data-testid="game-card"]').exists()).toBe(false)
    // 非分类态不出现分类专属模块，分类热门数据槽不补拉
    expect(wrapper.find('[data-testid="games-category-popular-shelf"]').exists()).toBe(false)
    expect(feeds.categoryPopular.ensureLoaded).not.toHaveBeenCalled()
  })

  it('renders the latest feed in a four-column desktop grid', () => {
    const wrapper = mount(GamesPage, { global })
    expect(wrapper.get('[data-testid="games-grid"]').classes()).toEqual(
      expect.arrayContaining(['grid', 'grid-cols-1', 'sm:grid-cols-2', 'lg:grid-cols-3', 'xl:grid-cols-4'])
    )
    expect(wrapper.findAll('[data-testid="games-grid"] [data-testid="game-card"]')).toHaveLength(8)
  })

  it('renders empty state for an empty backend feed', () => {
    for (const feed of Object.values(feeds)) feed.items.value = []
    const wrapper = mount(GamesPage, { global })
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="games-grid"]').exists()).toBe(false)
  })

  it('renders skeleton states while feeds are not loaded or loading fails', () => {
    for (const feed of [feeds.homePopular, feeds.latest]) {
      feed.items.value = []
      feed.loaded.value = false
      feed.pending.value = false
      feed.error.value = new Error('offline')
    }
    const wrapper = mount(GamesPage, { global })
    expect(wrapper.find('[data-testid="games-popular-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="games-skeleton"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="games-skeleton"]').findAll('.ef-shimmer').length).toBeGreaterThanOrEqual(8)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(false)
  })

  it('hides the showcase and shows a category empty message for an empty subcategory', async () => {
    setMockRoute({ query: { category: 'rpg' } })
    feeds.latest.items.value = []
    const wrapper = mount(GamesPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="games-showcase"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('该分类下暂无内容')
  })

  it('category mode layers popular shelf + latest grid + sibling nav', async () => {
    setMockRoute({ query: { category: 'rpg' } })
    const wrapper = mount(GamesPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="content-category-header"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="games-showcase"]').exists()).toBe(false)

    // 分类热门货架：immediate=false 的独立数据槽，直达时由 onMounted 补拉；前三名带名次徽章
    expect(feeds.categoryPopular.ensureLoaded).toHaveBeenCalled()
    const shelf = wrapper.get('[data-testid="games-category-popular-shelf"]')
    expect(shelf.text()).toContain('本分类热门')
    expect(shelf.findAll('[data-testid="game-card"]')).toHaveLength(8)
    expect(shelf.findAll('[data-testid="game-card-rank"]')).toHaveLength(3)

    // 最新网格小标题切换为「最新发布」，网格仍是 8 张卡
    const latest = wrapper.get('[data-testid="games-latest"]')
    expect(latest.text()).toContain('最新发布')
    expect(latest.findAll('[data-testid="game-card"]')).toHaveLength(8)
  })

  it('hides the category popular shelf when the category has too little popular content', async () => {
    setMockRoute({ query: { category: 'rpg' } })
    feeds.categoryPopular.items.value = feeds.categoryPopular.items.value.slice(0, 2)
    const wrapper = mount(GamesPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="games-category-popular-shelf"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="games-grid"] [data-testid="game-card"]')).toHaveLength(8)
  })
})
