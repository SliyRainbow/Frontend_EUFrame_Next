import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import LiteraturePage from '../../app/pages/literature.vue'
import type { ContentFeedItem } from '../../app/features/content/model/content-feed'

const feedState = vi.hoisted(() => ({
  items: { value: [] as ContentFeedItem[] }, pending: { value: false }, error: { value: null as unknown },
  nextCursor: { value: null as string | null }, hasMore: { value: false }, loaded: { value: true },
  loadingMore: { value: false }, loadInitial: vi.fn(), loadMore: vi.fn()
}))
vi.mock('../../app/composables/content/useContentFeed', () => ({ useContentFeed: () => feedState }))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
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

describe('LiteraturePage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    feedState.items.value = Array.from({ length: 8 }, (_, index) => content(index + 1))
    feedState.pending.value = false
    feedState.loaded.value = true
    feedState.loadingMore.value = false
  })

  it('renders a rotating featured work with a six-item reader chart', () => {
    const wrapper = mount(LiteraturePage, { global })
    expect(wrapper.find('[data-testid="page-header-title"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="channel-tabs"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="literature-editorial"]').text()).toContain('热门阅读')
    expect(wrapper.findAll('[data-testid="literature-feature-carousel"]')).toHaveLength(1)
    expect(wrapper.findAll('[data-testid="literature-carousel-rank"]')).toHaveLength(6)
    expect(wrapper.find('[data-testid="literature-reading-track"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('renders the latest feed in the responsive literature grid', () => {
    const wrapper = mount(LiteraturePage, { global })
    expect(wrapper.get('[data-testid="literature-book-grid"]').classes()).toEqual(
      expect.arrayContaining(['grid', 'grid-cols-1', 'md:grid-cols-2', 'xl:grid-cols-3'])
    )
    expect(wrapper.findAll('[data-testid="literature-book-card-title"]')).toHaveLength(8)
    wrapper.unmount()
  })

  it('renders empty state for an empty backend feed', () => {
    feedState.items.value = []
    const wrapper = mount(LiteraturePage, { global })
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="literature-book-grid"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('renders content-free rectangular skeletons while both feeds are pending', () => {
    feedState.items.value = []
    feedState.pending.value = true
    feedState.loaded.value = false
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
})
