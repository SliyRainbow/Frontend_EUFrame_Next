import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import { createEmptyVideoDetail, createVideoDetailPrototype } from '../../app/features/content/model/video-detail'
import { ApiError } from '../../app/services/http'

const authState = { authToken: ref<string | null>(null), isAuthenticated: ref(false), currentUser: ref(null), ensureWebSocketTicket: vi.fn(async () => null) }
const goToAuthPage = vi.fn()
const feedback = { success: vi.fn(), error: vi.fn() }
const siteSettings = { settings: ref({ content: { allowComments: true, allowDanmaku: true }, registration: { allowRegistration: true } }), refresh: vi.fn(async () => {}) }
const interactionMocks = {
  fetchCommentsPage: vi.fn(), fetchActionStatus: vi.fn(async () => ({ liked: false, collected: false })), postComment: vi.fn(),
  toggleAuthorFollow: vi.fn(), toggleCommentLike: vi.fn(), toggleCollect: vi.fn(), toggleLike: vi.fn()
}

vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => authState }))
vi.mock('../../app/composables/auth/useAuthNavigation', () => ({ useAuthNavigation: () => ({ goToAuthPage }) }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))
vi.mock('../../app/composables/system/useSiteSettings', () => ({ useSiteSettings: () => siteSettings }))
vi.mock('../../app/features/identity/api/follow-user', () => ({
  toggleUserFollow: interactionMocks.toggleAuthorFollow
}))
vi.mock('../../app/features/content/api/article-actions', () => ({
  fetchArticleComments: interactionMocks.fetchCommentsPage,
  fetchArticleActionStatus: interactionMocks.fetchActionStatus,
  postArticleComment: interactionMocks.postComment,
  setCommentLike: interactionMocks.toggleCommentLike,
  setArticleCollected: interactionMocks.toggleCollect,
  setArticleLike: interactionMocks.toggleLike
}))

const detailState = {
  detail: ref(createVideoDetailPrototype('prototype')),
  pending: ref(false),
  error: ref<unknown>(null),
  loaded: ref(false),
  danmakuPending: ref(false),
  commentsPending: ref(false),
  recommendationsPending: ref(false),
  load: vi.fn(async () => {}),
  loadDeferred: vi.fn(async () => {})
}

const useVideoDetailMock = vi.fn(() => detailState)

vi.mock('../../app/composables/content/useVideoDetail', () => ({
  useVideoDetail: useVideoDetailMock
}))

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
  props: ['player', 'danmaku', 'watching', 'canSendDanmaku', 'registrationAllowed'],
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
    detailState.danmakuPending.value = false
    detailState.commentsPending.value = false
    detailState.recommendationsPending.value = false
    detailState.load.mockReset()
    detailState.loadDeferred.mockReset()
    detailState.loadDeferred.mockResolvedValue(undefined)
    detailState.load.mockResolvedValue(undefined)
    useVideoDetailMock.mockClear()
    socketState.watching.value = 0
    socketState.connected.value = false
    socketState.error.value = null
    socketState.connect.mockClear()
    socketState.disconnect.mockClear()
    socketState.sendDanmaku.mockClear()
    authState.authToken.value = null
    authState.isAuthenticated.value = false
    authState.currentUser.value = null
    authState.ensureWebSocketTicket.mockClear()
    goToAuthPage.mockClear()
    feedback.success.mockClear()
    feedback.error.mockClear()
    siteSettings.settings.value = { content: { allowComments: true, allowDanmaku: true }, registration: { allowRegistration: true } }
    siteSettings.refresh.mockClear()
    interactionMocks.postComment.mockReset()
    interactionMocks.fetchActionStatus.mockClear()
  })

  it('uses the canonical recommendation fetcher instead of overriding it with an empty result', async () => {
    const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
    mount(VideoDetailPage, { global })
    await Promise.resolve()

    expect(useVideoDetailMock).toHaveBeenCalled()
    const lastCall = useVideoDetailMock.mock.calls.at(-1) as unknown as [unknown, Record<string, unknown>] | undefined
    expect(lastCall?.[1]).not.toHaveProperty('recommendationsFetcher')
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
      expect.arrayContaining(['text-[1.75rem]', 'font-extrabold', 'dark:text-slate-100'])
    )
    expect(wrapper.get('[data-testid="video-detail-main"]').classes()).toContain('space-y-5')
    expect(wrapper.get('[data-testid="video-detail-sidebar"]').classes()).toContain('lg:pt-10')
    expect(wrapper.get('[data-testid="article-action-rail"]').classes()).toEqual(
      expect.arrayContaining(['fixed', 'bottom-14', 'backdrop-blur-xl', 'lg:sticky', 'lg:top-28', 'lg:translate-x-3'])
    )
    expect(wrapper.get('[data-testid="article-action-rail"] button').classes()).toContain('lg:size-14')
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
    expect(wrapper.findAll('[data-testid="content-recommendation-list"]')).toHaveLength(2)
    expect(wrapper.get('[data-testid="content-recommendation-list"]').text()).toContain('更多内容')
    expect(wrapper.findAll('[data-testid="recommendation-cover-image"]')).toHaveLength(10)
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

  it('loads only deferred video data on mount because useAsyncData owns the base request', async () => {
    const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
    mount(VideoDetailPage, { global })
    await Promise.resolve()

    expect(detailState.load).not.toHaveBeenCalled()
    expect(detailState.loadDeferred).toHaveBeenCalled()
  })

  it('does not leak prototype data while the detail is empty (loading state)', async () => {
    detailState.detail.value = createEmptyVideoDetail('42')
    detailState.pending.value = true

    const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
    const wrapper = mount(VideoDetailPage, { global })
    await Promise.resolve()

    expect(wrapper.find('[data-testid="video-detail-title"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="video-detail-title-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="author-compact-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="author-profile-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="video-episode-scroller"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="desktop-episode-list"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="recommendation-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="video-detail-promotion"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="comment-skeleton"]').exists()).toBe(true)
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
    expect(wrapper.find('[data-testid="content-recommendation-list"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="video-detail-promotion"]').exists()).toBe(false)
  })

  it('blocks comment submission when the public comment policy is closed', async () => {
    const value = createVideoDetailPrototype('prototype')
    value.comments = []
    detailState.detail.value = value
    detailState.loaded.value = true
    authState.isAuthenticated.value = true
    authState.authToken.value = 'jwt'
    siteSettings.settings.value = { content: { allowComments: false, allowDanmaku: true }, registration: { allowRegistration: true } }

    const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
    const wrapper = mount(VideoDetailPage, { global })
    await Promise.resolve()

    expect(wrapper.get('[data-testid="comment-input"]').attributes('disabled')).toBeDefined()
    wrapper.getComponent({ name: 'CommentPanel' }).vm.$emit('comment-submit', { content: 'blocked' })
    await Promise.resolve()

    expect(interactionMocks.postComment).not.toHaveBeenCalled()
  })

  it('reports a server-side comment closure and refreshes public settings', async () => {
    const value = createVideoDetailPrototype('prototype')
    value.comments = []
    detailState.detail.value = value
    detailState.loaded.value = true
    authState.isAuthenticated.value = true
    authState.authToken.value = 'jwt'
    interactionMocks.postComment.mockRejectedValueOnce(new ApiError(500, '评论功能当前已关闭'))

    const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
    const wrapper = mount(VideoDetailPage, { global })
    await Promise.resolve()

    await wrapper.get('[data-testid="comment-input"]').setValue('test')
    await wrapper.get('[data-testid="comment-submit"]').trigger('click')
    await Promise.resolve()
    await Promise.resolve()

    expect(feedback.error).toHaveBeenCalledWith(expect.objectContaining({ message: '评论功能当前已关闭' }))
    expect(siteSettings.refresh).toHaveBeenCalled()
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
