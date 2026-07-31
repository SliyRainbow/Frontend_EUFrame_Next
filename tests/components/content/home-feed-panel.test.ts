import { mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref } from 'vue'
import HomeFeedPanel from '../../../app/components/content/home/HomeFeedPanel.vue'
import type { ContentFeedHandle } from '../../../app/composables/content/useContentFeed'
import type { ContentFeedItem } from '../../../app/features/content/model/content-feed'

const relayout = vi.fn()
const MasonryGridStub = defineComponent({
  name: 'MasonryGrid',
  inheritAttrs: false,
  props: { items: { type: Array, required: true } },
  emits: ['layout-ready'],
  setup(_, { expose }) {
    expose({ relayout })
  },
  template: `
    <div v-bind="$attrs" @click="$emit('layout-ready')">
      <div v-for="item in items" :key="item.id" data-testid="masonry-stub-item">
        <slot :item="item" />
      </div>
    </div>
  `
})

const global = {
  stubs: {
    MasonryGrid: MasonryGridStub,
    HomeFeedCard: {
      props: ['item'],
      template: '<div data-testid="home-feed-card-stub">{{ item.title }}</div>'
    },
    HomeFeedCardSkeleton: {
      props: ['index'],
      template: '<div data-testid="home-feed-card-skeleton">skeleton {{ index }}</div>'
    },
    InfiniteScrollSentinel: {
      props: ['hasMore', 'loadingMore'],
      emits: ['load-more'],
      template: '<button data-testid="sentinel-stub" @click="$emit(\'load-more\')">more</button>'
    },
    EmptyState: { template: '<div data-testid="empty-state" />' },
    UIcon: { props: ['name'], template: '<span :name="name" />' }
  }
}

function content(id: number): ContentFeedItem {
  return {
    id,
    authorId: id,
    title: `内容 ${id}`,
    coverUrl: null,
    summary: null,
    type: 'VIDEO',
    viewCount: id,
    likeCount: id,
    commentCount: 0,
    favoriteCount: 0,
    createdAt: null,
    authorNickname: null,
    authorAvatar: null,
    tags: [],
    preview: { kind: 'VIDEO', durationMs: null }
  }
}

function createFeed(overrides: Partial<{
  items: ContentFeedItem[]
  error: unknown
  loaded: boolean
  loadingMore: boolean
  hasMore: boolean
}> = {}): ContentFeedHandle {
  return {
    items: ref(overrides.items ?? []),
    pending: ref(false),
    error: ref(overrides.error),
    nextCursor: ref('cursor'),
    hasMore: ref(overrides.hasMore ?? true),
    loaded: ref(overrides.loaded ?? false),
    loadingMore: ref(overrides.loadingMore ?? false),
    refreshing: ref(false),
    loadInitial: vi.fn(async () => undefined),
    softRefresh: vi.fn(async () => undefined),
    replaceItems: vi.fn(),
    loadMore: vi.fn(async () => undefined),
    ensureLoaded: vi.fn(async () => undefined),
    isStale: ref(false),
    invalidate: vi.fn(),
    clear: vi.fn(),
    replaceSnapshot: vi.fn()
  }
}

function mountPanel(feed: ContentFeedHandle, active = true, channel: 'popular' | 'latest' = 'popular') {
  return mount(HomeFeedPanel, {
    props: { feed, active, channel },
    global
  })
}

describe('HomeFeedPanel', () => {
  beforeEach(() => relayout.mockClear())

  it('keeps initial skeleton and layout readiness independent per panel', async () => {
    const popular = mountPanel(createFeed({ items: [content(1)], loaded: true }), true, 'popular')
    const latest = mountPanel(createFeed(), false, 'latest')

    expect(popular.findAll('[data-testid="home-feed-card-skeleton"]')).toHaveLength(12)
    expect(latest.findAll('[data-testid="home-feed-card-skeleton"]')).toHaveLength(12)

    await popular.get('[data-testid="home-card-waterfall-popular"]').trigger('click')

    expect(popular.findAll('[data-testid="home-feed-card-skeleton"]')).toHaveLength(0)
    expect(latest.findAll('[data-testid="home-feed-card-skeleton"]')).toHaveLength(12)
    expect(popular.get('[data-testid="home-card-waterfall-stage-popular"]').classes()).toContain('relative')
  })

  it('adds six tail skeletons for loadMore and only mounts the active sentinel', () => {
    const active = mountPanel(createFeed({ items: [content(1), content(2)], loaded: true, loadingMore: true }), true)
    const hidden = mountPanel(createFeed({ items: [content(3)], loaded: true }), false, 'latest')

    expect(active.findAll('[data-testid="home-feed-card-stub"]')).toHaveLength(2)
    expect(active.findAll('[data-testid="home-feed-card-skeleton"]')).toHaveLength(18)
    expect(active.find('[data-testid="home-feed-sentinel-popular"]').exists()).toBe(true)
    expect(hidden.find('[data-testid="home-feed-sentinel-latest"]').exists()).toBe(false)
  })

  it('relayouts when a v-show-hidden panel becomes active', async () => {
    const wrapper = mountPanel(createFeed({ items: [content(1)], loaded: true }), false, 'latest')
    relayout.mockClear()

    await wrapper.setProps({ active: true })
    await nextTick()

    expect(relayout).toHaveBeenCalledTimes(1)
  })

  it('retries an initial error through ensureLoaded and never invokes random behavior', async () => {
    const feed = createFeed({ error: new Error('initial failed'), loaded: false })
    const wrapper = mountPanel(feed)

    await wrapper.get('[data-testid="home-feed-retry-popular"]').trigger('click')

    expect(feed.ensureLoaded).toHaveBeenCalledTimes(1)
    expect(feed.loadInitial).not.toHaveBeenCalled()
    expect(feed.softRefresh).not.toHaveBeenCalled()
  })

  it('keeps content on loadMore error and offers a lightweight retry', async () => {
    const feed = createFeed({ items: [content(1)], loaded: true, error: new Error('more failed') })
    const wrapper = mountPanel(feed)

    expect(wrapper.find('[data-testid="home-feed-card-stub"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="home-feed-load-more-error-popular"]').exists()).toBe(true)

    await wrapper.get('[data-testid="home-feed-load-more-retry-popular"]').trigger('click')

    expect(feed.error.value).toBeUndefined()
    expect(feed.loadMore).toHaveBeenCalledTimes(1)
    expect(feed.loadInitial).not.toHaveBeenCalled()
  })
})
