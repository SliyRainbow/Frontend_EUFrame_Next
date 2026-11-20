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

vi.mock('../../app/composables/content/useContentFeed', () => ({
  useContentFeed: (options: { cacheKey?: string }) => (options.cacheKey === 'video-hero' ? feeds.popular : feeds.latest)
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
      feed.items.value = Array.from({ length: 12 }, (_, index) => content(index + 1))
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

  it('shows one complete featured group above the independent exploration grid', () => {
    const wrapper = mount(VideoPage, { global })
    expect(wrapper.findAll('[data-testid="video-hero"]')).toHaveLength(1)
    expect(wrapper.findAll('[data-testid^="video-hero-thumbnail-"]')).toHaveLength(5)
    expect(wrapper.findAll('[data-testid^="video-hero-thumbnail-"]').every(button => button.text() === '' && Boolean(button.attributes('aria-label')))).toBe(true)
    expect(wrapper.find('[data-testid="content-discovery-leading-grid"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="content-feed-header"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="video-hero-toggle-rotation"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="video-hero-carousel"]').text()).not.toContain('编辑精选')
    expect(wrapper.get('[data-testid="content-discovery-grid"]').findAll('[data-testid="video-card-title"]').map(card => card.text()))
      .toEqual(feeds.latest.items.value.map(item => item.title))
  })

  it('switches the displayed work and keyboard focus through group thumbnails', async () => {
    const wrapper = mount(VideoPage, { global, attachTo: document.body })
    try {
      await wrapper.get('[data-testid="video-hero-thumbnail-1"]').trigger('click')
      expect(wrapper.get('[data-testid="video-hero-link"]').attributes('href')).toBe('/video/2')
      expect(wrapper.get('[data-testid="video-hero-thumbnail-1"]').attributes('aria-pressed')).toBe('true')
      await wrapper.get('[data-testid="video-hero-thumbnail-1"]').trigger('keydown', { key: 'ArrowRight' })
      expect(wrapper.get('[data-testid="video-hero-link"]').attributes('href')).toBe('/video/3')
      expect(document.activeElement).toBe(wrapper.get('[data-testid="video-hero-thumbnail-2"]').element)
    } finally { wrapper.unmount() }
  })


  it('switches hero carousel item from the thumbnail', async () => {
    const wrapper = mount(VideoPage, { global })

    expect(wrapper.get('[data-testid="video-hero-title"]').text()).toBe('后端视频 1')
    expect(wrapper.get('[data-testid="video-hero-link"]').attributes('href')).toBe('/video/1')

    await wrapper.get('[data-testid="video-hero-thumbnail-1"]').trigger('click')

    expect(wrapper.get('[data-testid="video-hero-title"]').text()).toBe('后端视频 2')
    expect(wrapper.get('[data-testid="video-hero-link"]').attributes('href')).toBe('/video/2')
    expect(wrapper.get('[data-testid="video-hero-thumbnail-1"]').element.closest('a')).toBeNull()
    await wrapper.get('[data-testid="video-hero-previous"]').trigger('click')
    expect(wrapper.get('[data-testid="video-hero-link"]').attributes('href')).toBe('/video/1')
    await wrapper.get('[data-testid="video-hero-previous"]').trigger('click')
    expect(wrapper.get('[data-testid="video-hero-link"]').attributes('href')).toBe('/video/5')
    await wrapper.get('[data-testid="video-hero-next"]').trigger('click')
    expect(wrapper.get('[data-testid="video-hero-link"]').attributes('href')).toBe('/video/1')
  })

  it('omits arrows for a single featured video', () => {
    feeds.popular.items.value = [content(1)]
    const wrapper = mount(VideoPage, { global })
    expect(wrapper.find('[data-testid="video-hero-next"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="video-hero-previous"]').exists()).toBe(false)
  })

  it('preserves exact article IDs and pauses rotation while keyboard focus is inside the hero', async () => {
    vi.useFakeTimers()
    feeds.popular.items.value[0]!.id = '9007199254740993'
    const wrapper = mount(VideoPage, { global })
    const carousel = wrapper.get('[data-testid="video-hero-carousel"]')
    await carousel.trigger('focusin')
    await carousel.trigger('keydown', { key: 'Tab' })
    await vi.advanceTimersByTimeAsync(5500)
    expect(wrapper.get('[data-testid="video-hero-link"]').attributes('href')).toBe('/video/9007199254740993')
    await carousel.trigger('focusout', { relatedTarget: null })
    await vi.advanceTimersByTimeAsync(5500)
    expect(wrapper.get('[data-testid="video-hero-link"]').attributes('href')).toBe('/video/2')
  })

  it('renders B-station-style grid with at least 8 video cards', () => {
    const wrapper = mount(VideoPage, { global })
    expect(wrapper.get('[data-testid="content-discovery-grid"]').classes()).toEqual(
      expect.arrayContaining(['content-card-grid'])
    )
    const titles = wrapper.findAll('[data-testid="video-card-title"]')
    expect(titles.length).toBeGreaterThanOrEqual(8)
    expect(wrapper.findAll('[data-testid="video-card-duration"]').length).toBeGreaterThanOrEqual(8)
  })

  it('renders empty state instead of video mock samples when backend feed is empty', () => {
    feeds.latest.items.value = []
    feeds.popular.items.value = []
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
    expect(wrapper.find('[data-testid="content-discovery-grid"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="video-card-title"]').length).toBeGreaterThanOrEqual(8)
  })

  it('shows one category feed and keeps the homepage Hero unloaded', async () => {
    setMockRoute({ query: { category: 'anim' } })
    const wrapper = mount(VideoPage, { global })
    await flushPromises()
    expect(feeds.popular.ensureLoaded).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="video-category-popular-shelf"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="content-discovery-grid"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="content-feed-heading"]').text()).toBe('探索视频')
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
    expect(wrapper.find('[data-testid="content-discovery-grid"]').exists()).toBe(true)
  })

  it('keeps the section home free of category-only modules', () => {
    const wrapper = mount(VideoPage, { global })

    expect(wrapper.find('[data-testid="video-category-popular-shelf"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('本分类热门')
    expect(feeds.popular.ensureLoaded).not.toHaveBeenCalled()
  })
})
