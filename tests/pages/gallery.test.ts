import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import GalleryPage from '../../app/pages/gallery.vue'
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
    feedState.items.value = Array.from({ length: 8 }, (_, index) => content(index + 1))
    feedState.loaded.value = true
    feedState.loadingMore.value = false
  })

  it('starts directly with gallery discovery content without a repeated page header', () => {
    const wrapper = mount(GalleryPage, { global })
    expect(wrapper.find('[data-testid="page-header-title"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="channel-tabs"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="gallery-masonry"]').exists()).toBe(true)
  })

  it('renders genre controls and the current masonry gallery cards', () => {
    const wrapper = mount(GalleryPage, { global })
    expect(wrapper.find('[data-testid="gallery-genre-bar"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="gallery-genre-bar"] button').classes()).toEqual(expect.arrayContaining([
      'bg-slate-900',
      'dark:bg-slate-700',
      'dark:text-slate-100'
    ]))
    expect(wrapper.find('[data-testid="gallery-masonry"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="gallery-card"]')).toHaveLength(8)
    expect(wrapper.findAll('[data-testid="gallery-masonry-item"]')).toHaveLength(8)
  })

  it('uses native columns for the initial gallery layout', () => {
    const wrapper = mount(GalleryPage, { global })
    const masonry = wrapper.get('[data-testid="gallery-masonry"]')
    expect(wrapper.find('[data-testid="masonry-grid"]').exists()).toBe(false)
    expect(masonry.classes()).toEqual(expect.arrayContaining([
      'columns-2',
      'sm:columns-3',
      'lg:columns-4',
      '2xl:columns-5'
    ]))
  })

  it('renders empty state for an empty backend feed', () => {
    feedState.items.value = []
    const wrapper = mount(GalleryPage, { global })
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="gallery-masonry"]').exists()).toBe(false)
  })
})
