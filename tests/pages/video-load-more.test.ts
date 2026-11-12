import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import InfiniteScrollSentinel from '../../app/components/content/common/InfiniteScrollSentinel.vue'

const loadMore = vi.fn()

vi.mock('../../app/composables/content/useContentFeed', () => ({
  useContentFeed: () => ({
    items: ref([
      {
        id: 1,
        authorId: 1,
        title: '后端视频',
        coverUrl: null,
        summary: null,
        type: 'VIDEO',
        viewCount: 12,
        likeCount: 3,
        commentCount: 0,
        favoriteCount: 0,
        createdAt: '2026-05-02T12:00:00',
        authorNickname: '作者',
        authorAvatar: null,
        tags: [],
        preview: { kind: 'VIDEO', durationMs: null }
      }
    ]),
    pending: ref(false),
    error: ref(null),
    nextCursor: ref('next'),
    hasMore: ref(true),
    loaded: ref(true),
    loadingMore: ref(false),
    autoLoadExhausted: ref(false),
    continueAutoLoad: vi.fn(),
    loadInitial: vi.fn(),
    loadMore
  })
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

describe('VideoPage infinite scroll sentinel', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    loadMore.mockClear()
  })

  it('renders an infinite scroll sentinel that triggers cursor loading', async () => {
    const { default: VideoPage } = await import('../../app/pages/video/index.vue')
    const wrapper = mount(VideoPage, { global })

    const sentinel = wrapper.get('[data-testid="content-discovery-sentinel"]')
    expect(sentinel).toBeTruthy()
    expect(wrapper.find('[data-testid="content-feed-load-more"]').exists()).toBe(false)

    const sentinelComponent = wrapper.findComponent(InfiniteScrollSentinel)
    sentinelComponent.vm.$emit('load-more')
    await wrapper.vm.$nextTick()

    expect(loadMore).toHaveBeenCalledTimes(1)
  })
})
