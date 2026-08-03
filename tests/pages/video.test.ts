import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import VideoPage from '../../app/pages/video/index.vue'
import type { ContentFeedItem } from '../../app/features/content/model/content-feed'

const feedState = vi.hoisted(() => ({
  items: { value: [] as ContentFeedItem[] },
  pending: { value: false },
  error: { value: null as unknown },
  nextCursor: { value: null as string | null },
  hasMore: { value: false },
  loaded: { value: true },
  loadingMore: { value: false },
  loadInitial: vi.fn(),
  loadMore: vi.fn()
}))

vi.mock('../../app/composables/content/useContentFeed', () => ({
  useContentFeed: () => feedState
}))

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
    feedState.items.value = Array.from({ length: 8 }, (_, index) => content(index + 1))
    feedState.pending.value = false
    feedState.error.value = null
    feedState.nextCursor.value = null
    feedState.hasMore.value = false
    feedState.loaded.value = true
    feedState.loadingMore.value = false
    feedState.loadInitial.mockClear()
    feedState.loadMore.mockClear()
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

    await wrapper.get('[data-testid="video-hero-indicator-1"]').trigger('click')

    expect(wrapper.get('[data-testid="video-hero-title"]').text()).toBe('后端视频 2')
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
    feedState.items.value = []
    const wrapper = mount(VideoPage, { global })

    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="video-card"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('视频示例标题')
  })
})
