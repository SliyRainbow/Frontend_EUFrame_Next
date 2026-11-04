import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import LiteraturePage from '../../app/pages/literature/index.vue'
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
// 页面有三个 feed：首页热门轮播（无 category）、最新网格、分类态「本分类热门」货架，按 cacheKey 分流
vi.mock('../../app/composables/content/useContentFeed', () => ({
  useContentFeed: (options: { cacheKey?: string }) => {
    if (options.cacheKey === 'literature-feed:category-popular') return feeds.categoryPopular
    if (options.cacheKey === 'literature-discovery:popular') return feeds.homePopular
    return feeds.latest
  }
}))

const taxonomyMock = vi.hoisted(() => vi.fn<() => Promise<ContentTaxonomyCatalog>>())
vi.mock('../../app/features/content/api/content-taxonomy', () => ({ fetchContentTaxonomy: taxonomyMock }))

function catalog(): ContentTaxonomyCatalog {
  return {
    dimensions: [{
      id: '3', articleType: 'LITERATURE', key: 'genre', nameZh: '题材', nameEn: 'Genre',
      description: null, selectionMode: 'MULTI', active: true, position: 0,
      terms: [
        { id: '30', dimensionId: '3', key: 'novel', nameZh: '长篇小说', nameEn: 'Novels', description: null, parentId: null, active: true, position: 0 },
        { id: '31', dimensionId: '3', key: 'short-stories', nameZh: '短篇微小说', nameEn: 'Shorts', description: null, parentId: null, active: true, position: 1 },
        { id: '32', dimensionId: '3', key: 'alternate-universe', nameZh: '平行宇宙', nameEn: 'AU', description: null, parentId: null, active: true, position: 2 }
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
    id, authorId: id, title: `后端文学 ${id}`, coverUrl: `/book-${id}.jpg`, summary: `简介 ${id}`,
    type: 'LITERATURE', viewCount: id * 10, likeCount: id, commentCount: 0, favoriteCount: 0,
    createdAt: '2026-05-10T08:30:00', authorNickname: `作者 ${id}`, authorAvatar: null,
    tags: ['短篇'], preview: { kind: 'LITERATURE', wordCount: 12000, readingMinutes: 40 }
  }
}

function setItems(items: ContentFeedItem[], targets = Object.values(feeds)) {
  for (const feed of targets) feed.items.value = items
}

describe('LiteraturePage', () => {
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

  it('renders a rotating featured work with a six-item reader chart', () => {
    const wrapper = mount(LiteraturePage, { global })
    expect(wrapper.find('[data-testid="page-header-title"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="channel-tabs"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="literature-editorial"]').text()).toContain('热门阅读')
    expect(wrapper.findAll('[data-testid="literature-feature-carousel"]')).toHaveLength(1)
    expect(wrapper.findAll('[data-testid="literature-carousel-rank"]')).toHaveLength(6)
    expect(wrapper.find('[data-testid="literature-reading-track"]').exists()).toBe(false)
    // 非分类态不出现分类专属模块，分类热门数据槽不补拉
    expect(wrapper.find('[data-testid="literature-category-popular-shelf"]').exists()).toBe(false)
    expect(feeds.categoryPopular.ensureLoaded).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('renders the latest feed in the responsive literature grid', () => {
    const wrapper = mount(LiteraturePage, { global })
    expect(wrapper.get('[data-testid="literature-book-grid"]').classes()).toEqual(
      expect.arrayContaining(['grid', 'grid-cols-1', 'md:grid-cols-2', 'xl:grid-cols-3'])
    )
    expect(wrapper.findAll('[data-testid="literature-book-grid"] [data-testid="literature-book-card-title"]')).toHaveLength(8)
    wrapper.unmount()
  })

  it('renders empty state for an empty backend feed', () => {
    setItems([])
    const wrapper = mount(LiteraturePage, { global })
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="literature-book-grid"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('renders content-free rectangular skeletons while both feeds are pending', () => {
    setItems([])
    for (const feed of [feeds.homePopular, feeds.latest]) {
      feed.pending.value = true
      feed.loaded.value = false
    }
    const wrapper = mount(LiteraturePage, { global })

    const popularSkeleton = wrapper.get('[data-testid="literature-popular-skeleton"]')
    const latestSkeleton = wrapper.get('[data-testid="literature-skeleton"]')
    const placeholders = [...popularSkeleton.findAll('.ef-shimmer'), ...latestSkeleton.findAll('.ef-shimmer')]

    expect(placeholders.length).toBeGreaterThan(10)
    expect(placeholders.every(item => item.classes().includes('rounded-[var(--md-sys-shape-extra-large)]'))).toBe(true)
    expect(wrapper.find('.rounded-full').exists()).toBe(false)
    expect(popularSkeleton.get('[data-testid="literature-popular-skeleton-cover"]').classes()).toContain('aspect-[3/4]')
    expect(popularSkeleton.get('[data-testid="literature-popular-skeleton-content"]').classes()).toEqual(expect.arrayContaining(['grid-cols-1', 'sm:grid-cols-[minmax(12rem,0.65fr)_minmax(0,1.35fr)]']))
    expect(latestSkeleton.findAll('[data-testid="literature-book-card-skeleton"]')).toHaveLength(9)
    wrapper.unmount()
  })

  it('renders skeletons while feeds encounter error or remain not loaded', () => {
    setItems([])
    for (const feed of [feeds.homePopular, feeds.latest]) {
      feed.pending.value = false
      feed.loaded.value = false
      feed.error.value = new Error('failed')
    }
    const wrapper = mount(LiteraturePage, { global })

    expect(wrapper.find('[data-testid="literature-popular-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="literature-skeleton"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="literature-book-card-skeleton"]')).toHaveLength(9)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('category mode layers popular shelf + latest grid + sibling nav', async () => {
    setMockRoute({ query: { category: 'novel' } })
    const wrapper = mount(LiteraturePage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="content-category-header"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="literature-editorial"]').exists()).toBe(false)

    // 分类热门货架：immediate=false 的独立数据槽，直达时由 onMounted 补拉；前三名带名次徽章
    expect(feeds.categoryPopular.ensureLoaded).toHaveBeenCalled()
    const shelf = wrapper.get('[data-testid="literature-category-popular-shelf"]')
    expect(shelf.text()).toContain('本分类热门')
    expect(shelf.findAll('[data-testid="literature-book-card"]')).toHaveLength(8)
    expect(shelf.findAll('[data-testid="literature-book-card-rank"]')).toHaveLength(3)

    // 最新网格小标题切换为「最新发布」，网格仍是 8 张书卡
    const latest = wrapper.get('[data-testid="literature-latest"]')
    expect(latest.text()).toContain('最新发布')
    expect(latest.findAll('[data-testid="literature-book-card-title"]')).toHaveLength(8)
    wrapper.unmount()
  })

  it('hides the category popular shelf when the category has too little popular content', async () => {
    setMockRoute({ query: { category: 'novel' } })
    feeds.categoryPopular.items.value = feeds.categoryPopular.items.value.slice(0, 2)
    const wrapper = mount(LiteraturePage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="literature-category-popular-shelf"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="literature-book-grid"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('shows a category empty message when an active subcategory has no books', async () => {
    setMockRoute({ query: { category: 'novel' } })
    feeds.latest.items.value = []
    const wrapper = mount(LiteraturePage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="literature-editorial"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('该分类下暂无内容')
    wrapper.unmount()
  })
})
