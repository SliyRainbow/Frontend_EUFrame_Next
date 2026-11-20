import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import GalleryPage from '../../app/pages/gallery/index.vue'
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
vi.mock('../../app/composables/content/useContentFeed', () => ({
  useContentFeed: (options: { cacheKey?: string }) => {
    if (options.cacheKey === 'gallery-feed:category-popular') return feeds.categoryPopular
    if (options.cacheKey === 'gallery-hero') return feeds.homePopular
    return feeds.latest
  }
}))

const taxonomyMock = vi.hoisted(() => vi.fn<() => Promise<ContentTaxonomyCatalog>>())
vi.mock('../../app/features/content/api/content-taxonomy', () => ({ fetchContentTaxonomy: taxonomyMock }))

function catalog(): ContentTaxonomyCatalog {
  return {
    dimensions: [{
      id: '5', articleType: 'GALLERY', key: 'format', nameZh: '形式', nameEn: 'Format',
      description: null, selectionMode: 'MULTI', active: true, position: 0,
      terms: [
        { id: '50', dimensionId: '5', key: 'scenery', nameZh: '场景插画', nameEn: 'Scenery', description: null, parentId: null, active: true, position: 0 },
        { id: '51', dimensionId: '5', key: 'comics', nameZh: '连环漫画', nameEn: 'Comics', description: null, parentId: null, active: true, position: 1 },
        { id: '52', dimensionId: '5', key: 'concepts', nameZh: '角色设定', nameEn: 'Concepts', description: null, parentId: null, active: true, position: 2 }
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
    id, authorId: id, title: `后端图集 ${id}`, coverUrl: `/gallery-${id}.jpg`, summary: null,
    type: 'GALLERY', viewCount: id * 10, likeCount: id, commentCount: 0, favoriteCount: 0,
    createdAt: '2026-05-10T08:30:00', authorNickname: `画师 ${id}`, authorAvatar: null,
    tags: [`类型${id % 3}`, '插画'],
    preview: { kind: 'GALLERY', layoutStyle: 'MASONRY', aspectRatio: id % 2 ? '4:5' : '1:1' }
  }
}

describe('GalleryPage', () => {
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

  it('shows one featured gallery above the independent discovery masonry', () => {
    const wrapper = mount(GalleryPage, { global })
    expect(wrapper.find('[data-testid="page-header-title"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="channel-tabs"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="gallery-feature-showcase"]')).toHaveLength(1)
    expect(wrapper.findAll('[data-testid="gallery-feature-card"]')).toHaveLength(6)
    expect(wrapper.find('[data-testid="content-discovery-grid"]').exists()).toBe(true)
    // 非分类态不出现分类专属模块，分类热门数据槽不补拉
    expect(wrapper.find('[data-testid="gallery-category-popular-shelf"]').exists()).toBe(false)
    expect(feeds.categoryPopular.ensureLoaded).not.toHaveBeenCalled()
  })

  it('uses real subcategories instead of filtering only loaded tags', async () => {
    const wrapper = mount(GalleryPage, { global })
    await flushPromises()
    expect(wrapper.find('[data-testid="gallery-genre-bar"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="content-feed-category-comics"]').text()).toBe('连环漫画')
    expect(wrapper.find('[data-testid="content-discovery-grid"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="content-discovery-grid"]').findAll('[data-testid="gallery-card"]')).toHaveLength(8)
    expect(wrapper.find('[data-testid="content-discovery-sentinel"]').exists()).toBe(true)
  })

  it('uses the shared responsive grid for the gallery waterfall', () => {
    const wrapper = mount(GalleryPage, { global })
    const masonry = wrapper.get('[data-testid="content-discovery-grid"]')
    expect(wrapper.find('[data-testid="masonry-grid"]').exists()).toBe(false)
    expect(masonry.classes()).toEqual(expect.arrayContaining([
      'content-card-grid'
    ]))
  })

  it('renders empty state for an empty backend feed', () => {
    for (const feed of Object.values(feeds)) feed.items.value = []
    const wrapper = mount(GalleryPage, { global })
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="content-discovery-grid"]').exists()).toBe(false)
  })

  it('keeps one server-filtered category grid with shared navigation', async () => {
    setMockRoute({ query: { category: 'scenery' } })
    const wrapper = mount(GalleryPage, { global })
    await flushPromises()
    expect(wrapper.find('[data-testid="content-category-header"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="gallery-category-popular-shelf"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="content-feed-heading"]').text()).toBe('探索图集')
    expect(wrapper.get('[data-testid="content-discovery-grid"]').findAll('[data-testid="gallery-card"]')).toHaveLength(8)
    expect(feeds.categoryPopular.ensureLoaded).not.toHaveBeenCalled()
  })

  it('hides the category popular shelf when the category has too little popular content', async () => {
    setMockRoute({ query: { category: 'scenery' } })
    feeds.categoryPopular.items.value = feeds.categoryPopular.items.value.slice(0, 2)
    const wrapper = mount(GalleryPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="gallery-category-popular-shelf"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="content-discovery-grid"]').exists()).toBe(true)
  })

  it('shows a category empty message when an active subcategory has no items', async () => {
    setMockRoute({ query: { category: 'scenery' } })
    feeds.latest.items.value = []
    const wrapper = mount(GalleryPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('暂时没有匹配的推荐')
    expect(wrapper.find('[data-testid="gallery-feature-showcase"]').exists()).toBe(false)
  })
})
