import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import { createEmptyVideoDetail, createVideoDetailPrototype } from '../../app/services/content/video-detail'

const detailState = {
  detail: ref(createVideoDetailPrototype('prototype')),
  pending: ref(false),
  error: ref<unknown>(null),
  loaded: ref(false),
  load: vi.fn(async () => {})
}

vi.mock('../../app/composables/content/useVideoDetail', () => ({
  useVideoDetail: () => detailState
}))

// 页面在 onMounted 里会拉一次 /stats 的 REST 快照，用 vi.mock 避免触发真实 $fetch。
vi.mock('../../app/services/content/video-detail', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../app/services/content/video-detail')>()
  return {
    ...original,
    fetchVideoStats: vi.fn(async () => ({ watching: 0 }))
  }
})

// 页面在 onMounted 里会建立 STOMP-over-SockJS 通道，单元测试里不需要真连接，stub 掉即可。
const socketState = {
  watching: ref(0),
  connected: ref(false),
  error: ref<unknown>(null),
  connect: vi.fn(async () => {}),
  disconnect: vi.fn(async () => {}),
  sendDanmaku: vi.fn(() => {})
}
vi.mock('../../app/composables/content/useVideoSocket', () => ({
  useVideoSocket: () => socketState
}))

// 页面级测试只验证布局 / 条件渲染，不关心 artplayer 内部。
// 把 VideoPlayerPanel 整体 stub 掉以避免 happy-dom 跑不动 artplayer-plugin-danmuku 的 Worker。
const VideoPlayerPanelStub = {
  props: ['player', 'danmaku', 'watching'],
  template: `
    <section data-testid="video-player-panel">
      <div data-testid="artplayer-container" class="aspect-video">
        <img v-if="player.posterUrl" data-testid="video-player-poster" :src="player.posterUrl" />
      </div>
      <div data-testid="danmaku-input-bar">发射</div>
    </section>
  `
}

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    VideoPlayerPanel: VideoPlayerPanelStub
  }
}

describe('VideoDetailPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    setMockRoute({ params: { id: 'prototype' } })
    detailState.detail.value = createVideoDetailPrototype('prototype')
    detailState.pending.value = false
    detailState.error.value = null
    detailState.loaded.value = false
    detailState.load.mockReset()
    detailState.load.mockResolvedValue(undefined)
    socketState.watching.value = 0
    socketState.connected.value = false
    socketState.error.value = null
    socketState.connect.mockClear()
    socketState.disconnect.mockClear()
    socketState.sendDanmaku.mockClear()
  })

  it('renders a video detail prototype with player, actions, author, episodes, recommendations and comments', async () => {
    const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
    const wrapper = mount(VideoDetailPage, { global })
    await Promise.resolve()

    expect(wrapper.get('[data-testid="video-detail-page"]').classes()).toEqual(
      expect.arrayContaining(['grid', 'gap-6', 'pb-28', 'lg:pb-0', 'lg:grid-cols-[5.5rem_minmax(0,1fr)_20rem]'])
    )
    expect(wrapper.find('[data-testid="video-detail-back"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="video-detail-title"]').text()).toContain('入门级教学')
    expect(wrapper.get('[data-testid="video-detail-title"]').classes()).toEqual(
      expect.arrayContaining(['text-[1.75rem]', 'font-extrabold'])
    )
    expect(wrapper.get('[data-testid="video-detail-main"]').classes()).toContain('space-y-5')
    expect(wrapper.get('[data-testid="video-detail-sidebar"]').classes()).toContain('lg:pt-10')
    expect(wrapper.get('[data-testid="resource-action-rail"]').classes()).toEqual(
      expect.arrayContaining(['fixed', 'bottom-14', 'backdrop-blur-xl', 'lg:sticky', 'lg:top-28', 'lg:translate-x-3'])
    )
    expect(wrapper.get('[data-testid="resource-action-rail"] button').classes()).toContain('lg:size-14')
    expect(wrapper.find('[data-testid="video-player-panel"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="artplayer-container"]').classes()).toContain('aspect-video')
    expect(wrapper.get('[data-testid="video-player-poster"]').attributes('src')).toContain('/prototype/video-detail/')
    expect(wrapper.get('[data-testid="author-compact-bar"]').classes()).toContain('lg:hidden')
    expect(wrapper.get('[data-testid="video-episode-scroller"]').classes()).toEqual(
      expect.arrayContaining(['overflow-hidden', 'lg:hidden'])
    )
    expect(wrapper.get('[data-testid="video-episode-scroller-track"]').classes()).toContain('overflow-x-auto')
    expect(wrapper.get('[data-testid="desktop-author-profile"]').classes()).toEqual(expect.arrayContaining(['hidden', 'lg:block']))
    expect(wrapper.get('[data-testid="desktop-episode-list"]').classes()).toEqual(expect.arrayContaining(['hidden', 'lg:block']))
    expect(wrapper.get('[data-testid="danmaku-input-bar"]').text()).toContain('发射')
    expect(wrapper.get('[data-testid="author-profile-card"]').text()).toContain('Exist')
    expect(wrapper.get('[data-testid="author-cover-image"]').attributes('src')).toContain('/prototype/video-detail/')
    expect(wrapper.get('[data-testid="author-avatar-image"]').attributes('src')).toContain('/prototype/video-detail/')
    expect(wrapper.get('[data-testid="video-episode-list"]').text()).toContain('头的画法')
    expect(wrapper.get('[data-testid="recommendation-list"]').text()).toContain('猜你喜欢')
    expect(wrapper.findAll('[data-testid="recommendation-cover-image"]')).toHaveLength(5)
    expect(wrapper.get('[data-testid="comment-panel"]').text()).toContain('评论')
  })

  it('renders title from backend payload supplied through useVideoDetail', async () => {
    const backendDetail = createVideoDetailPrototype('backend')
    backendDetail.title = '后端真实视频：编排日常'
    detailState.detail.value = backendDetail

    const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
    const wrapper = mount(VideoDetailPage, { global })
    await Promise.resolve()

    expect(wrapper.get('[data-testid="video-detail-title"]').text()).toContain('后端真实视频')
  })

  it('triggers useVideoDetail.load() on mount so the backend resource is fetched', async () => {
    const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
    mount(VideoDetailPage, { global })
    await Promise.resolve()

    expect(detailState.load).toHaveBeenCalled()
  })

  it('does not leak prototype data while the detail is empty (loading state)', async () => {
    detailState.detail.value = createEmptyVideoDetail('42')
    detailState.pending.value = true

    const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
    const wrapper = mount(VideoDetailPage, { global })
    await Promise.resolve()

    expect(wrapper.find('[data-testid="video-detail-title"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="video-detail-title-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="author-compact-bar"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="desktop-author-profile"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="video-episode-scroller"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="desktop-episode-list"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="recommendation-list"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="video-detail-promotion"]').exists()).toBe(false)
    // 评论区头部仍然显示，但没有任何评论项目
    expect(wrapper.findAll('[data-testid="comment-avatar-image"]')).toHaveLength(0)
    expect(wrapper.find('[data-testid="comment-avatar-fallback"]').exists()).toBe(false)
  })

  it('hides empty side blocks when the backend payload omits episodes/recommendations/promotion', async () => {
    const lean = createVideoDetailPrototype('lean')
    lean.episodes = []
    lean.recommendations = []
    lean.promotionImageUrl = ''
    detailState.detail.value = lean
    detailState.loaded.value = true

    const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
    const wrapper = mount(VideoDetailPage, { global })
    await Promise.resolve()

    expect(wrapper.find('[data-testid="video-detail-title"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="video-episode-scroller"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="desktop-episode-list"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="recommendation-list"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="video-detail-promotion"]').exists()).toBe(false)
  })

  it('shows an error block with retry button when load() rejects', async () => {
    detailState.detail.value = createEmptyVideoDetail('99')
    detailState.error.value = new Error('网络断开')

    const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
    const wrapper = mount(VideoDetailPage, { global })
    await Promise.resolve()

    const errorBox = wrapper.get('[data-testid="video-detail-error"]')
    expect(errorBox.text()).toContain('网络断开')

    detailState.load.mockClear()
    await wrapper.get('[data-testid="video-detail-retry"]').trigger('click')
    expect(detailState.load).toHaveBeenCalled()
  })
})
