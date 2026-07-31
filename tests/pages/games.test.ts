import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import GamesPage from '../../app/pages/games.vue'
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
    id, authorId: id, title: `后端游戏 ${id}`, coverUrl: `/game-${id}.jpg`, summary: `简介 ${id}`,
    type: 'GAME', viewCount: id * 10, likeCount: id, commentCount: 0, favoriteCount: 0,
    createdAt: '2026-05-10T08:30:00', authorNickname: `开发者 ${id}`, authorAvatar: null,
    tags: ['冒险', '独立'], preview: { kind: 'GAME', engine: 'Unity' }
  }
}

describe('GamesPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    feedState.items.value = Array.from({ length: 8 }, (_, index) => content(index + 1))
    feedState.loaded.value = true
    feedState.loadingMore.value = false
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
  })

  it('renders the latest feed in a four-column desktop grid', () => {
    const wrapper = mount(GamesPage, { global })
    expect(wrapper.get('[data-testid="games-grid"]').classes()).toEqual(
      expect.arrayContaining(['grid', 'grid-cols-1', 'sm:grid-cols-2', 'lg:grid-cols-3', 'xl:grid-cols-4'])
    )
    expect(wrapper.findAll('[data-testid="games-grid"] [data-testid="game-card"]')).toHaveLength(8)
  })

  it('renders empty state for an empty backend feed', () => {
    feedState.items.value = []
    const wrapper = mount(GamesPage, { global })
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="games-grid"]').exists()).toBe(false)
  })
})
