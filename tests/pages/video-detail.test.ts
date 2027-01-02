import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import { createEmptyVideoDetail } from '../../app/features/content/model/videoDetail'
import { createVideoDetailFixture } from '../fixtures/video-detail'
import { ApiError } from '../../app/services/http'
import { ApiProblemCode } from '../../app/services/apiProblemCode'
import { defaultUploadRules } from '../../app/utils/uploadPolicy'

const authState = {
  authToken: ref<string | null>(null), sessionKey: ref('guest:0'), isAuthenticated: ref(false),
  currentUser: ref(null), ensureWebSocketTicket: vi.fn(async () => null)
}
const openAuthDialog = vi.fn()
const feedback = { success: vi.fn(), error: vi.fn() }
const siteSettings = { settings: ref({ content: { allowComments: true, allowDanmaku: true }, registration: { allowRegistration: true }, upload: defaultUploadRules() }), refresh: vi.fn(async () => {}) }
const interactionMocks = {
  fetchCommentsPage: vi.fn(), fetchActionStatus: vi.fn(async () => ({ liked: false, collected: false })), postComment: vi.fn(),
  setAuthorFollowing: vi.fn(), toggleCommentLike: vi.fn(), toggleCollect: vi.fn(), toggleLike: vi.fn()
}

vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => authState }))
vi.mock('../../app/composables/auth/useAuthDialog', () => ({ useAuthDialog: () => ({ openAuthDialog }) }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))
vi.mock('../../app/composables/system/useSiteSettings', () => ({ useSiteSettings: () => siteSettings }))
vi.mock('../../app/features/user/api/follow', () => ({
  setFollowing: interactionMocks.setAuthorFollowing
}))
vi.mock('../../app/features/content/api/articleActions', () => ({
  deleteArticleComment: vi.fn(async () => {}),
  fetchArticleCommentReplies: vi.fn(),
  fetchArticleCommentThread: vi.fn(),
  fetchArticleComments: interactionMocks.fetchCommentsPage,
  fetchArticleActionStatus: interactionMocks.fetchActionStatus,
  postArticleComment: interactionMocks.postComment,
  setCommentLike: interactionMocks.toggleCommentLike,
  setArticleCollected: interactionMocks.toggleCollect,
  setArticleLike: interactionMocks.toggleLike
}))

const detailState = {
  detail: ref(createVideoDetailFixture('prototype')),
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
const stubSeekSpy = vi.fn()
const stubRequestAutoplaySpy = vi.fn()
const VideoPlayerPanelStub = {
  props: ['player', 'danmaku', 'watching', 'canSendDanmaku', 'registrationAllowed'],
  emits: ['danmaku-send', 'time-change', 'request-auth', 'ended'],
  methods: {
    seek: stubSeekSpy,
    requestAutoplayNext: stubRequestAutoplaySpy
  },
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
  it('leaves a card-only short summary out of the detail page', async () => {
    detailState.detail.value.summary = 'A short introduction to the film'
    detailState.detail.value.description = ''
    detailState.detail.value.tags = []
    const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
    const wrapper = mount(VideoDetailPage, { global })

    expect(wrapper.find('[data-testid="video-detail-intro"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('A short introduction to the film')
    expect(wrapper.find('[data-testid="video-player-panel"]').exists()).toBe(true)
  })

  beforeEach(() => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false)
    resetNuxtImportMocks()
    setMockRoute({ params: { id: 'prototype' } })
    detailState.detail.value = createVideoDetailFixture('prototype')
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
    openAuthDialog.mockClear()
    feedback.success.mockClear()
    feedback.error.mockClear()
    siteSettings.settings.value = { content: { allowComments: true, allowDanmaku: true }, registration: { allowRegistration: true }, upload: defaultUploadRules() }
    siteSettings.refresh.mockClear()
    interactionMocks.postComment.mockReset()
    interactionMocks.fetchActionStatus.mockClear()
    stubSeekSpy.mockClear()
    stubRequestAutoplaySpy.mockClear()
    window.localStorage.clear()
  })

  afterEach(() => vi.restoreAllMocks())

  it('uses the canonical recommendation fetcher instead of overriding it with an empty result', async () => {
    const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
    mount(VideoDetailPage, { global })
    await Promise.resolve()

    expect(useVideoDetailMock).toHaveBeenCalled()
    const lastCall = useVideoDetailMock.mock.calls.at(-1) as unknown as [unknown, Record<string, unknown>] | undefined
    expect(lastCall?.[1]).not.toHaveProperty('recommendationsFetcher')
  })

  it('renders a video detail prototype with player, actions, author, episodes, recommendations and comments', async () => {
    detailState.loaded.value = true
    const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
    const wrapper = mount(VideoDetailPage, { global })
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.get('[data-testid="video-detail-page"]').classes()).toEqual(
      expect.arrayContaining(['grid', 'gap-6', 'lg:grid-cols-[5.5rem_minmax(0,1fr)]', 'xl:grid-cols-[5.5rem_minmax(0,1fr)_20rem]'])
    )
    expect(wrapper.find('[data-testid="video-detail-back"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="video-detail-title"]').text()).toContain('入门级教学')
    expect(wrapper.get('[data-testid="video-detail-title-row"]').classes()).toEqual(
      expect.arrayContaining(['text-[1.75rem]', 'font-extrabold', 'dark:text-slate-100'])
    )
    expect(wrapper.get('[data-testid="video-detail-main"]').classes()).toContain('space-y-5')
    expect(wrapper.get('[data-testid="video-detail-sidebar"]').classes()).toContain('xl:pt-10')
    expect(wrapper.get('[data-testid="article-action-rail"]').classes()).toEqual(
      expect.arrayContaining(['flex', 'lg:sticky', 'lg:top-28', 'lg:translate-x-3'])
    )
    expect(wrapper.get('[data-testid="article-action-rail"] button').classes()).toContain('lg:size-14')
    expect(wrapper.find('[data-testid="video-player-panel"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="artplayer-container"]').classes()).toContain('aspect-video')
    expect(wrapper.get('[data-testid="video-player-poster"]').attributes('src')).toContain('/test-fixtures/video-detail/')
    expect(wrapper.get('[data-testid="author-compact-bar"]').classes()).toContain('lg:hidden')
    expect(wrapper.get('[data-testid="mobile-episode-list"]').classes()).toContain('lg:hidden')
    expect(wrapper.find('[data-testid="mobile-episode-list"] [data-testid="video-episode-view-toggle"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="desktop-author-profile"]').classes()).toEqual(expect.arrayContaining(['hidden', 'lg:block']))
    expect(wrapper.get('[data-testid="desktop-episode-list"]').classes()).toEqual(expect.arrayContaining(['hidden', 'lg:block']))
    expect(wrapper.get('[data-testid="danmaku-input-bar"]').text()).toContain('发射')
    expect(wrapper.get('[data-testid="author-profile-card"]').text()).toContain('Exist')
    expect(wrapper.get('[data-testid="author-cover-image"]').attributes('src')).toContain('/test-fixtures/video-detail/')
    expect(wrapper.get('[data-testid="author-avatar-image"]').attributes('src')).toContain('/test-fixtures/video-detail/')
    expect(wrapper.get('[data-testid="video-episode-list"]').text()).toContain('头的画法')
    expect(wrapper.findAll('[data-testid="content-recommendation-list"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="content-recommendation-list"]').text()).toContain('更多内容')
    // fixture 有 5 条推荐、每条都带封面；移动端推荐位下线后只剩桌面一处，因此是 5 张而非 10 张。
    expect(wrapper.findAll('[data-testid="recommendation-cover-image"]')).toHaveLength(5)
    expect(wrapper.get('[data-testid="comment-panel"]').text()).toContain('评论')
  })

  it('renders title from backend payload supplied through useVideoDetail', async () => {
    const backendDetail = createVideoDetailFixture('backend')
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
    const previousFetch = (globalThis as { $fetch?: unknown }).$fetch
    ;(globalThis as { $fetch?: unknown }).$fetch = vi.fn(() => new Promise(() => {}))
    try {
      detailState.detail.value = createEmptyVideoDetail('42')
      detailState.pending.value = true

      const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
      const wrapper = mount(VideoDetailPage, { global })
      await vi.dynamicImportSettled()
      await flushPromises()

      expect(wrapper.find('[data-testid="video-detail-title"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="video-detail-title-skeleton"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="author-compact-skeleton"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="author-profile-skeleton"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="mobile-episode-list"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="desktop-episode-list"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="recommendation-skeleton"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="comment-skeleton"]').exists()).toBe(true)
      expect(wrapper.findAll('[data-testid="comment-avatar-image"]')).toHaveLength(0)
      expect(wrapper.find('[data-testid="comment-avatar-fallback"]').exists()).toBe(false)
    } finally {
      ;(globalThis as { $fetch?: unknown }).$fetch = previousFetch
    }
  })

  it('hides empty side blocks when the backend payload omits episodes and recommendations', async () => {
    const lean = createVideoDetailFixture('lean')
    lean.episodes = []
    lean.recommendations = []
    detailState.detail.value = lean
    detailState.loaded.value = true

    const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
    const wrapper = mount(VideoDetailPage, { global })
    await Promise.resolve()

    expect(wrapper.find('[data-testid="video-detail-title"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="mobile-episode-list"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="desktop-episode-list"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="content-recommendation-list"]').exists()).toBe(false)
  })

  it('switches the source, poster and subtitles together when another episode is picked', async () => {
    const value = createVideoDetailFixture('prototype')
    value.episodes = [
      { id: 'ep-1', title: '第一集', duration: '01:00', active: true, sourceUrl: '/ep1.mp4', posterUrl: '/ep1.jpg', subtitles: [] },
      { id: 'ep-2', title: '第二集', duration: '01:00', active: false, sourceUrl: '/ep2.mp4', posterUrl: '/ep2.jpg', subtitles: [{ url: '/ep2.srt', type: 'srt', label: '中文' }] }
    ]
    detailState.detail.value = value
    detailState.loaded.value = true

    const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
    const wrapper = mount(VideoDetailPage, { global })
    await Promise.resolve()

    await wrapper.get('[data-testid="desktop-episode-list"]').findAll('[data-testid="video-episode-item"]')[1]!.trigger('click')
    expect(wrapper.getComponent(VideoPlayerPanelStub).props('player')).toMatchObject({
      sourceUrl: '/ep2.mp4', posterUrl: '/ep2.jpg', subtitles: [{ url: '/ep2.srt', type: 'srt', label: '中文' }]
    })
  })

  it('blocks comment submission when the public comment policy is closed', async () => {
    const value = createVideoDetailFixture('prototype')
    value.comments = []
    detailState.detail.value = value
    detailState.loaded.value = true
    authState.isAuthenticated.value = true
    authState.authToken.value = 'jwt'
    siteSettings.settings.value = { content: { allowComments: false, allowDanmaku: true }, registration: { allowRegistration: true }, upload: defaultUploadRules() }

    const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
    const wrapper = mount(VideoDetailPage, { global })
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.get('[data-testid="comment-input"]').attributes('disabled')).toBeDefined()
    const submitHandler = wrapper.getComponent({ name: 'CommentPanel' }).props('onSubmitComment') as ((payload: { content: string }) => Promise<unknown>) | undefined
    await submitHandler?.({ content: 'blocked' })

    expect(interactionMocks.postComment).not.toHaveBeenCalled()
  })

  it('reports a server-side comment closure and refreshes public settings', async () => {
    const value = createVideoDetailFixture('prototype')
    value.comments = []
    detailState.detail.value = value
    detailState.loaded.value = true
    authState.isAuthenticated.value = true
    authState.authToken.value = 'jwt'
    // 按业务码识别，不依赖后端文案措辞或当前语言
    interactionMocks.postComment.mockRejectedValueOnce(
      new ApiError(403, '评论功能当前已关闭', ApiProblemCode.COMMENTS_CLOSED)
    )

    const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
    const wrapper = mount(VideoDetailPage, { global })
    await vi.dynamicImportSettled()
    await flushPromises()

    await wrapper.get('[data-testid="comment-input"]').setValue('test')
    await wrapper.get('[data-testid="comment-submit"]').trigger('click')
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()

    expect(wrapper.get('[data-testid="comment-error"]').text()).toContain('评论功能当前已关闭')
    expect((wrapper.get('[data-testid="comment-input"]').element as HTMLTextAreaElement).value).toBe('test')
    expect(feedback.error).not.toHaveBeenCalled()
    expect(siteSettings.refresh).toHaveBeenCalled()
  })

  it('shows a retryable error when the detail request fails', async () => {
    detailState.detail.value = createEmptyVideoDetail('99')
    detailState.error.value = new Error('网络断开')

    const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
    const wrapper = mount(VideoDetailPage, { global })
    await Promise.resolve()

    expect(wrapper.find('[data-testid="video-detail-title-skeleton"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="load-error-state"]').exists()).toBe(true)
    // 传输层的原始文案任何情况下都不该出现在界面上。
    expect(wrapper.text()).not.toContain('网络断开')
  })

  it('omits the top video player stage when no playable sourceUrl exists once loaded', async () => {
    const empty = createEmptyVideoDetail('77')
    empty.title = '纯介绍视频稿件'
    empty.description = '<p>外链视频介绍正文</p>'
    detailState.detail.value = empty
    detailState.loaded.value = true

    const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
    const wrapper = mount(VideoDetailPage, { global })
    await Promise.resolve()

    expect(wrapper.find('[data-testid="video-player-panel"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="video-player-empty"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="video-detail-description"]').text()).toContain('外链视频介绍正文')
  })

  it('auto-advances to the next episode after a cancelable countdown when autoplay is enabled', async () => {
    vi.useFakeTimers()
    const value = createVideoDetailFixture('prototype')
    value.player.sourceUrl = '/ep1.mp4'
    value.episodes = [
      { id: 'ep-1', title: '第一集', duration: '01:00', active: true, sourceUrl: '/ep1.mp4', posterUrl: '/ep1.jpg', subtitles: [] },
      { id: 'ep-2', title: '第二集', duration: '01:00', active: false, sourceUrl: '/ep2.mp4', posterUrl: '/ep2.jpg', subtitles: [] }
    ]
    detailState.detail.value = value
    detailState.loaded.value = true

    const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
    const wrapper = mount(VideoDetailPage, { global })
    await Promise.resolve()

    // Enable autoplay next
    await wrapper.get('[data-testid="desktop-episode-list"] [data-testid="video-episode-autoplay-toggle"]').trigger('click')

    // Emit player ended -> countdown banner appears
    wrapper.getComponent(VideoPlayerPanelStub).vm.$emit('ended')
    await Promise.resolve()
    expect(wrapper.find('[data-testid="autoplay-countdown-banner"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="autoplay-countdown-banner"]').text()).toContain('第二集')

    // Cancelling stops automatic transition
    await wrapper.get('[data-testid="autoplay-cancel-button"]').trigger('click')
    expect(wrapper.find('[data-testid="autoplay-countdown-banner"]').exists()).toBe(false)
    vi.advanceTimersByTime(6000)
    await Promise.resolve()
    expect(wrapper.getComponent(VideoPlayerPanelStub).props('player')).toMatchObject({ sourceUrl: '/ep1.mp4' })

    // Trigger ended again and let countdown complete
    wrapper.getComponent(VideoPlayerPanelStub).vm.$emit('ended')
    await Promise.resolve()
    expect(wrapper.find('[data-testid="autoplay-countdown-banner"]').exists()).toBe(true)
    vi.advanceTimersByTime(5000)
    await Promise.resolve()

    expect(wrapper.find('[data-testid="autoplay-countdown-banner"]').exists()).toBe(false)
    expect(stubRequestAutoplaySpy).toHaveBeenCalledTimes(1)
    expect(wrapper.getComponent(VideoPlayerPanelStub).props('player')).toMatchObject({ sourceUrl: '/ep2.mp4' })
  })

  it('seeks the video player when a row in the collapsible Danmaku List panel is clicked', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('/danmaku')) {
        return {
          data: {
            items: [
              { messageId: 'm1', episodeId: 'ep-1', userId: 'u1', text: '高能预警', time: 33.5, color: '#FFFFFF', mode: 0 }
            ],
            nextCursor: null,
            hasMore: false
          }
        }
      }
      throw new Error(`unexpected fetch: ${url}`)
    })
    ;(globalThis as Record<string, unknown>).$fetch = fetchMock

    const value = createVideoDetailFixture('prototype')
    value.episodes = [
      { id: 'ep-1', title: '第一集', duration: '01:00', active: true, sourceUrl: '/ep1.mp4', posterUrl: '/ep1.jpg', subtitles: [] }
    ]
    detailState.detail.value = value
    detailState.loaded.value = true

    const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
    const wrapper = mount(VideoDetailPage, { global })
    await Promise.resolve()

    await wrapper.get('[data-testid="danmaku-list-toggle"]').trigger('click')
    await flushPromises()

    const row = wrapper.get('[data-testid="danmaku-list-item"]')
    expect(row.text()).toContain('00:33')
    expect(row.text()).toContain('高能预警')

    await row.trigger('click')
    expect(stubSeekSpy).toHaveBeenCalledWith(33.5)
  })
})
