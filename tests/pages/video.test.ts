import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import VideoPage from '../../app/pages/video/index.vue'
import type { ContentFeedItem } from '../../app/features/content/model/content-feed'
import type { ContentTaxonomyCatalog } from '../../app/features/content/api/content-taxonomy'

const feeds = vi.hoisted(() => {
  function makeFeed() {
    return {
      items: { value: [] as ContentFeedItem[] },
      pending: { value: false },
      error: { value: null as unknown },
      nextCursor: { value: null as string | null },
      hasMore: { value: false },
      loaded: { value: true },
      loadingMore: { value: false },
      refreshing: { value: false },
      loadInitial: vi.fn(),
      ensureLoaded: vi.fn(),
      softRefresh: vi.fn(),
      loadMore: vi.fn(),
      autoLoadExhausted: { value: false },
      continueAutoLoad: vi.fn()
    }
  }
  return { latest: makeFeed(), popular: makeFeed() }
})

// 页面用两个 feed：主网格（latest）+ 分类态「本分类热门」货架（随时间衰减的热度 trending），按 options.sort 分流
vi.mock('../../app/composables/content/useContentFeed', () => ({
  useContentFeed: (options: { sort?: string }) => (options.sort === 'trending' ? feeds.popular : feeds.latest)
}))

const taxonomyMock = vi.hoisted(() => vi.fn<() => Promise<ContentTaxonomyCatalog>>())
vi.mock('../../app/features/content/api/content-taxonomy', () => ({ fetchContentTaxonomy: taxonomyMock }))

function catalog(): ContentTaxonomyCatalog {
  return {
    dimensions: [
      {
        id: '1', articleType: 'VIDEO', key: 'genre', nameZh: '题材', nameEn: 'Genre',
        description: null, selectionMode: 'SINGLE', active: true, position: 0,
        terms: [
          { id: '10', dimensionId: '1', key: 'anim', nameZh: '动画', nameEn: 'Animation', description: null, parentId: null, active: true, position: 0 },
          { id: '11', dimensionId: '1', key: 'pmv', nameZh: '音乐剪辑', nameEn: 'PMV / AMV', description: null, parentId: null, active: true, position: 1 },
          { id: '12', dimensionId: '1', key: 'documentary', nameZh: '纪实节目', nameEn: 'Documentary', description: null, parentId: null, active: true, position: 2 }
        ]
      }
    ]
  }
}

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

function content(id: number, title = `后端视频 ${id}`): ContentFeedItem {
  return {
    id,
    authorId: id,
    title,
    coverUrl: `/covers/video-${id}.jpg`,
    summary: null,
    type: 'VIDEO',
    viewCount: id * 10,
    likeCount: id,
    commentCount: 0,
    favoriteCount: 0,
    createdAt: `2026-05-${String(id).padStart(2, '0')}T12:00:00`,
    authorNickname: `作者 ${id}`,
    authorAvatar: null,
    tags: [],
    preview: { kind: 'VIDEO', durationMs: 83000 }
  }
}

describe('VideoPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    taxonomyMock.mockReset().mockResolvedValue(catalog())
    for (const feed of [feeds.latest, feeds.popular]) {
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

  it('renders header with localized title and description', () => {
    const wrapper = mount(VideoPage, { global })
    expect(wrapper.get('h1').text()).toBe('视频')
    expect(wrapper.get('h1').classes()).toContain('sr-only')
    expect(wrapper.find('[data-testid="page-header"]').exists()).toBe(false)
  })

  it('does not render generic channel tabs on static media subpage', () => {
    const wrapper = mount(VideoPage, { global })
    expect(wrapper.find('[data-testid="channel-tabs"]').exists()).toBe(false)
  })

  it('renders B-station-style carousel hero with one large banner and side video grid without module frame', () => {
    const wrapper = mount(VideoPage, { global })
    const hero = wrapper.get('[data-testid="video-hero"]')
    expect(hero.classes()).toEqual(expect.arrayContaining(['grid', 'gap-3', 'lg:grid-cols-[1.15fr_1.85fr]']))
    expect(hero.classes()).not.toEqual(expect.arrayContaining(['rounded-xl', 'bg-gradient-to-br', 'p-4']))
    expect(hero.text()).toContain('精选推荐')
    const carousel = hero.get('[data-testid="video-hero-carousel"]')
    const cover = hero.get('[data-testid="video-hero-cover"]')
    expect(carousel.classes()).toEqual(expect.arrayContaining(['aspect-video', 'min-h-0', 'lg:h-full']))
    expect(cover.classes()).toEqual(expect.arrayContaining(['absolute', 'inset-0', 'h-full', 'w-full', 'object-cover']))
    expect(hero.get('[data-testid="video-hero-side-grid"]').classes()).toEqual(
      expect.arrayContaining(['grid', 'grid-cols-2', 'sm:grid-cols-3'])
    )
    expect(hero.findAll('[data-testid="video-card"]').length).toBeGreaterThanOrEqual(6)
  })

  it('switches hero carousel item from the indicator', async () => {
    const wrapper = mount(VideoPage, { global })

    expect(wrapper.get('[data-testid="video-hero-title"]').text()).toBe('后端视频 1')
    expect(wrapper.get('[data-testid="video-hero-link"]').attributes('href')).toBe('/video/1')

    await wrapper.get('[data-testid="video-hero-indicator-1"]').trigger('click')

    expect(wrapper.get('[data-testid="video-hero-title"]').text()).toBe('后端视频 2')
    expect(wrapper.get('[data-testid="video-hero-link"]').attributes('href')).toBe('/video/2')
    expect(wrapper.get('[data-testid="video-hero-indicator-1"]').element.closest('a')).toBeNull()
  })

  it('preserves exact article IDs and pauses rotation while keyboard focus is inside the hero', async () => {
    vi.useFakeTimers()
    feeds.latest.items.value[0]!.id = '9007199254740993'
    const wrapper = mount(VideoPage, { global })
    const carousel = wrapper.get('[data-testid="video-hero-carousel"]')
    await carousel.trigger('focusin')
    await vi.advanceTimersByTimeAsync(5500)
    expect(wrapper.get('[data-testid="video-hero-link"]').attributes('href')).toBe('/video/9007199254740993')
    await carousel.trigger('focusout', { relatedTarget: null })
    await vi.advanceTimersByTimeAsync(5500)
    expect(wrapper.get('[data-testid="video-hero-link"]').attributes('href')).toBe('/video/2')
  })

  it('renders B-station-style grid with at least 8 video cards', () => {
    const wrapper = mount(VideoPage, { global })
    expect(wrapper.get('[data-testid="card-list"]').classes()).toEqual(
      expect.arrayContaining(['grid', 'grid-cols-1', 'sm:grid-cols-2', 'lg:grid-cols-3', 'xl:grid-cols-4'])
    )
    const titles = wrapper.findAll('[data-testid="video-card-title"]')
    expect(titles.length).toBeGreaterThanOrEqual(8)
    expect(wrapper.findAll('[data-testid="video-card-duration"]').length).toBeGreaterThanOrEqual(8)
  })

  it('renders empty state instead of video mock samples when backend feed is empty', () => {
    feeds.latest.items.value = []
    const wrapper = mount(VideoPage, { global })

    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="video-card"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('视频示例标题')
  })

  it('hides the featured hero and keeps only the grid when a subcategory is active', () => {
    setMockRoute({ query: { category: 'anim' } })
    const wrapper = mount(VideoPage, { global })

    // 精选 hero 属"精选"维度、与子分类正交，筛选态下隐藏，只留分类页头 + 货架 + 网格
    expect(wrapper.find('[data-testid="content-category-header"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="video-hero"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="card-list"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="video-card-title"]').length).toBeGreaterThanOrEqual(8)
  })

  it('category mode layers popular shelf + latest grid + sibling nav, and lazy-loads the popular feed', async () => {
    setMockRoute({ query: { category: 'anim' } })
    const wrapper = mount(VideoPage, { global })
    await flushPromises()

    // 热门货架是 immediate=false 的独立数据槽，直达分类页时由 onMounted 补拉
    expect(feeds.popular.ensureLoaded).toHaveBeenCalled()
    const shelf = wrapper.get('[data-testid="video-category-popular-shelf"]')
    expect(shelf.text()).toContain('本分类热门')
    expect(shelf.findAll('[data-testid="video-card"]').length).toBe(8)
    // 前三名带排名徽章，热门货架与最新网格在视觉上拉开
    expect(shelf.findAll('[data-testid="video-card-rank"]')).toHaveLength(3)

    // 最新网格带小标题，与热门货架形成分层
    expect(wrapper.find('[data-testid="card-list"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('最新发布')
  })

  it('hides the popular shelf when the category has too little popular content', async () => {
    setMockRoute({ query: { category: 'anim' } })
    feeds.popular.items.value = feeds.popular.items.value.slice(0, 2)
    const wrapper = mount(VideoPage, { global })
    await flushPromises()

    // 不足一排（<4）时整条隐藏，避免稀疏分类反而更显空
    expect(wrapper.find('[data-testid="video-category-popular-shelf"]').exists()).toBe(false)
  })

  it('hides the popular shelf when the popular feed errors', async () => {
    setMockRoute({ query: { category: 'anim' } })
    feeds.popular.error.value = new Error('boom')
    const wrapper = mount(VideoPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="video-category-popular-shelf"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="card-list"]').exists()).toBe(true)
  })

  it('keeps the section home free of category-only modules', () => {
    const wrapper = mount(VideoPage, { global })

    expect(wrapper.find('[data-testid="video-category-popular-shelf"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('本分类热门')
    expect(feeds.popular.ensureLoaded).not.toHaveBeenCalled()
  })
})
