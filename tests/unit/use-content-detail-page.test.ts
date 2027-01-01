import { createSSRApp, defineComponent, h, nextTick, ref, type Ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute, useSeoMeta } from '#imports'
import { useContentDetailPage, type ContentDetailPageModel } from '../../app/composables/content/useContentDetailPage'
import { ApiError } from '../../app/services/http'
import { ApiProblemCode } from '../../app/services/apiProblemCode'
import type { ContentArticleDetail } from '../../app/features/content/model/article'

const auth = {
  authToken: ref<string | null>(null),
  sessionKey: ref('guest:0'),
  isAuthenticated: ref(false),
  currentUser: ref<{ id: string } | null>(null)
}
const openAuthDialog = vi.fn()
const feedback = { success: vi.fn(), error: vi.fn() }
const siteSettings = {
  settings: ref({ content: { allowComments: true } }),
  refresh: vi.fn(async () => {})
}
const fetchContentArticleMock = vi.fn()
const actionMocks = vi.hoisted(() => ({
  fetchStatus: vi.fn(async (_id: string, _options?: { signal?: AbortSignal }) => ({ liked: false, collected: false })),
  setLike: vi.fn(async () => true),
  setCollect: vi.fn(async () => true),
  postComment: vi.fn()
}))

vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => auth }))
vi.mock('../../app/composables/auth/useAuthDialog', () => ({ useAuthDialog: () => ({ openAuthDialog }) }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))
vi.mock('../../app/composables/system/useSiteSettings', () => ({ useSiteSettings: () => siteSettings }))
vi.mock('../../app/features/user/api/profile', () => ({ fetchUserProfile: vi.fn(async () => null) }))
vi.mock('../../app/features/user/api/follow', () => ({ setFollowing: vi.fn(async () => ({ followed: true })) }))
vi.mock('../../app/features/content/api/article', () => ({
  fetchContentArticle: (...args: unknown[]) => fetchContentArticleMock(...args)
}))
vi.mock('../../app/features/content/api/articleActions', () => ({
  fetchArticleActionStatus: actionMocks.fetchStatus,
  setArticleLike: actionMocks.setLike,
  setArticleCollected: actionMocks.setCollect,
  postArticleComment: actionMocks.postComment,
  fetchArticleComments: vi.fn(async () => ({ items: [], nextCursor: null, hasMore: false })),
  fetchArticleCommentReplies: vi.fn(),
  fetchArticleCommentThread: vi.fn(async () => ({
    id: '12345',
    userId: 'u-1',
    author: 'Author',
    avatarUrl: '',
    content: '<p>Thread</p>',
    postedAt: 'now',
    likes: 0,
    isLiked: false,
    children: []
  })),
  setCommentLike: vi.fn(async () => true),
  deleteArticleComment: vi.fn(async () => 1),
  editArticleComment: vi.fn(),
  pinArticleComment: vi.fn(),
  unpinArticleComment: vi.fn()
}))

interface TestDetailModel extends ContentDetailPageModel {
  commentCount: number
}

function createTestDetail(id = '42', overrides: Partial<TestDetailModel> = {}): TestDetailModel {
  return {
    id,
    title: `Title ${id}`,
    liked: false,
    collected: false,
    commentCount: 5,
    actions: [
      { key: 'like', label: 'Like', icon: 'like', count: '3', countable: true },
      { key: 'comment', label: 'Comment', icon: 'comment', count: '5', countable: true }
    ],
    comments: [],
    author: {
      id: 'author-1',
      nickname: 'Author',
      level: 1,
      bio: '',
      avatarUrl: '',
      coverUrl: '',
      followed: false,
      stats: []
    },
    ...overrides
  }
}

function createDomainHarness(initial: TestDetailModel, initialLoaded = true) {
  const detail = ref(initial) as Ref<TestDetailModel>
  const loaded = ref(initialLoaded)
  const error = ref<unknown>(null)
  const commentsPending = ref(false)
  const recommendationsPending = ref(false)
  const commentsError = ref<unknown>(null)
  const recommendationsError = ref<unknown>(null)
  const loadDeferred = vi.fn(async () => {})
  const retrySection = vi.fn(async () => {})

  return {
    detail,
    loaded,
    error,
    commentsPending,
    recommendationsPending,
    commentsError,
    recommendationsError,
    loadDeferred,
    retrySection
  }
}

function mountComposable<R>(factory: () => R) {
  let result!: R
  const Host = defineComponent({
    setup() {
      result = factory()
      return () => h('div')
    }
  })
  const wrapper = mount(Host)
  return { wrapper, result }
}

describe('useContentDetailPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    setMockRoute({ params: { id: '42' }, query: {} })
    auth.authToken.value = null
    auth.sessionKey.value = 'guest:0'
    auth.isAuthenticated.value = false
    auth.currentUser.value = null
    openAuthDialog.mockClear()
    feedback.success.mockClear()
    feedback.error.mockClear()
    siteSettings.settings.value = { content: { allowComments: true } }
    siteSettings.refresh.mockClear()
    fetchContentArticleMock.mockReset()
    fetchContentArticleMock.mockResolvedValue({ id: '42', title: 'Fetched' } as unknown as ContentArticleDetail)
    actionMocks.fetchStatus.mockClear()
    actionMocks.setLike.mockClear()
    actionMocks.setCollect.mockClear()
    actionMocks.postComment.mockReset()
  })

  it('parses route id and numeric targetCommentId while ignoring non-numeric comment queries', async () => {
    setMockRoute({ params: { id: ['99', 'ignored'] }, query: { comment: '12345' } })
    const harness = createDomainHarness(createTestDetail('99'))
    const { result, wrapper } = mountComposable(() => useContentDetailPage({
      asyncDataKeyPrefix: 'test-detail',
      mapArticle: article => createTestDetail(String(article.id)),
      useDetail: () => harness,
      messages: { notFound: 'Not found' },
      sharePayload: () => null
    }))
    await flushPromises()

    expect(result.id.value).toBe('99')
    expect(result.targetCommentId.value).toBe('12345')

    setMockRoute({ query: { comment: 'abc-invalid' } })
    expect(result.targetCommentId.value).toBe('')
    wrapper.unmount()
  })

  it('translates 401, 404, and rating-restricted errors with caller-supplied messages', async () => {
    // 401
    fetchContentArticleMock.mockRejectedValueOnce(new ApiError(401, 'Unauthorized'))
    const harness401 = createDomainHarness(createTestDetail('42'), false)
    const run401 = mountComposable(() => useContentDetailPage({
      asyncDataKeyPrefix: 'err-401',
      mapArticle: article => createTestDetail(String(article.id)),
      useDetail: () => harness401,
      messages: { notFound: 'Missing item' },
      sharePayload: () => null
    }))
    await flushPromises()
    expect(run401.result.error.value).toMatchObject({ statusCode: 401 })
    run401.wrapper.unmount()

    // 404 with custom message
    fetchContentArticleMock.mockRejectedValueOnce(new ApiError(404, 'Not found'))
    const harness404 = createDomainHarness(createTestDetail('42'), false)
    const run404 = mountComposable(() => useContentDetailPage({
      asyncDataKeyPrefix: 'err-404',
      mapArticle: article => createTestDetail(String(article.id)),
      useDetail: () => harness404,
      messages: { notFound: 'Custom 404 message' },
      sharePayload: () => null
    }))
    await flushPromises()
    expect(run404.result.error.value).toMatchObject({ statusCode: 404, message: 'Custom 404 message' })
    run404.wrapper.unmount()

    // Rating-restricted with explicit raw-key override (music compatibility)
    fetchContentArticleMock.mockRejectedValueOnce(new ApiError(403, 'Restricted', ApiProblemCode.RATING_RESTRICTED))
    const harnessRestricted = createDomainHarness(createTestDetail('42'), false)
    const runRestricted = mountComposable(() => useContentDetailPage({
      asyncDataKeyPrefix: 'err-rating',
      mapArticle: article => createTestDetail(String(article.id)),
      useDetail: () => harnessRestricted,
      messages: {
        notFound: 'Missing',
        ratingRestricted: 'music.detail.ratingRestricted'
      },
      sharePayload: () => null
    }))
    await flushPromises()
    expect(runRestricted.result.error.value).toMatchObject({
      statusCode: 403,
      message: 'music.detail.ratingRestricted',
      data: { code: ApiProblemCode.RATING_RESTRICTED }
    })
    expect(runRestricted.result.isRatingRestricted.value).toBe(true)
    runRestricted.wrapper.unmount()
  })

  it('propagates 404 errors during onServerPrefetch with the caller notFound message', async () => {
    fetchContentArticleMock.mockRejectedValue(new ApiError(404, 'Missing on server'))
    const harness = createDomainHarness(createTestDetail('42'), false)

    const ServerComponent = defineComponent({
      setup() {
        useContentDetailPage({
          asyncDataKeyPrefix: 'ssr-404',
          mapArticle: article => createTestDetail(String(article.id)),
          useDetail: () => harness,
          messages: { notFound: 'SSR custom not found' },
          sharePayload: () => null,
          isServer: true
        })
        return () => h('div', 'ssr')
      }
    })

    let capturedError: unknown = null
    const app = createSSRApp(ServerComponent)
    app.config.errorHandler = (err) => {
      capturedError = err
    }

    await renderToString(app)
    expect(capturedError).toMatchObject({
      statusCode: 404,
      message: 'SSR custom not found'
    })
  })

  it('supports both model commentCount sync mode and action-count fallback mode', async () => {
    auth.isAuthenticated.value = true
    auth.authToken.value = 'jwt'
    actionMocks.postComment.mockResolvedValue({
      id: 'c-100',
      userId: 'u-1',
      author: 'User',
      avatarUrl: '',
      content: '<p>Hello</p>',
      postedAt: 'now',
      likes: 0,
      isLiked: false,
      children: []
    })

    // Mode 1: model commentCount sync (gallery / game / literature)
    const modelHarness = createDomainHarness(createTestDetail('42', { commentCount: 5 }))
    const modelRun = mountComposable(() => useContentDetailPage({
      asyncDataKeyPrefix: 'comments-model',
      mapArticle: article => createTestDetail(String(article.id)),
      useDetail: () => modelHarness,
      messages: { notFound: 'Not found' },
      sharePayload: () => null,
      commentCount: {
        get: d => d.commentCount,
        update: (d, delta) => { d.commentCount += delta }
      }
    }))
    await flushPromises()
    expect(modelRun.result.commentTotalCount.value).toBe(5)

    await modelRun.result.submitComment({ content: 'Hello' })
    await flushPromises()
    expect(modelHarness.detail.value.commentCount).toBe(6)
    expect(modelRun.result.actionCount('comment')).toBe('6')
    expect(modelRun.result.commentTotalCount.value).toBe(6)
    modelRun.wrapper.unmount()

    // Mode 2: action-count fallback mode (music / video)
    const actionHarness = createDomainHarness(createTestDetail('42', { commentCount: 99 }))
    const actionRun = mountComposable(() => useContentDetailPage({
      asyncDataKeyPrefix: 'comments-action',
      mapArticle: article => createTestDetail(String(article.id)),
      useDetail: () => actionHarness,
      messages: { notFound: 'Not found' },
      sharePayload: () => null
    }))
    await flushPromises()
    expect(actionRun.result.commentTotalCount.value).toBe(5)

    await actionRun.result.submitComment({ content: 'Hello again' })
    await flushPromises()
    expect(actionHarness.detail.value.commentCount).toBe(99)
    expect(actionRun.result.actionCount('comment')).toBe('6')
    expect(actionRun.result.commentTotalCount.value).toBe(6)
    actionRun.wrapper.unmount()
  })

  it('respects autoSyncLifecycle toggle and optional seo registration', async () => {
    auth.isAuthenticated.value = true
    auth.authToken.value = 'jwt'

    // Enabled by default + seo provided
    const enabledHarness = createDomainHarness(createTestDetail('42'), true)
    const enabledRun = mountComposable(() => useContentDetailPage({
      asyncDataKeyPrefix: 'lifecycle-on',
      mapArticle: article => createTestDetail(String(article.id)),
      useDetail: () => enabledHarness,
      messages: { notFound: 'Not found' },
      sharePayload: () => null,
      seo: current => ({ title: () => current.value.title })
    }))
    await flushPromises()

    expect(enabledHarness.loadDeferred).toHaveBeenCalled()
    expect(actionMocks.fetchStatus).toHaveBeenCalled()
    expect(useSeoMeta).toHaveBeenCalledTimes(1)
    enabledRun.wrapper.unmount()

    // Disabled (video mode) + seo omitted
    actionMocks.fetchStatus.mockClear()
    useSeoMeta.mockClear()
    const disabledHarness = createDomainHarness(createTestDetail('42'), true)
    const disabledRun = mountComposable(() => useContentDetailPage({
      asyncDataKeyPrefix: 'lifecycle-off',
      mapArticle: article => createTestDetail(String(article.id)),
      useDetail: () => disabledHarness,
      messages: { notFound: 'Not found' },
      sharePayload: () => null,
      autoSyncLifecycle: false
    }))
    await flushPromises()

    expect(disabledHarness.loadDeferred).not.toHaveBeenCalled()
    expect(actionMocks.fetchStatus).not.toHaveBeenCalled()
    expect(useSeoMeta).not.toHaveBeenCalled()
    disabledRun.wrapper.unmount()
  })

  it('fetches action status exactly once on SSR mount, client detail-to-detail navigation, and auth change', async () => {
    // 1. SSR hydration mount (loaded = true at mount)
    auth.isAuthenticated.value = true
    auth.authToken.value = 'jwt'
    auth.sessionKey.value = 'user:1'
    let capturedSignal: AbortSignal | undefined
    actionMocks.fetchStatus.mockImplementationOnce(async (_id: string, options?: { signal?: AbortSignal }) => {
      capturedSignal = options?.signal
      return { liked: true, collected: false }
    })

    const harness = createDomainHarness(createTestDetail('42'), true)
    const { result, wrapper } = mountComposable(() => useContentDetailPage({
      asyncDataKeyPrefix: 'dedupe-ssr',
      mapArticle: article => createTestDetail(String(article.id)),
      useDetail: () => harness,
      messages: { notFound: 'Not found' },
      sharePayload: () => null
    }))
    await flushPromises()

    expect(actionMocks.fetchStatus).toHaveBeenCalledTimes(1)
    expect(actionMocks.fetchStatus).toHaveBeenCalledWith('42', expect.any(Object))
    expect(capturedSignal?.aborted).toBe(false)
    expect(result.activeKeys.value).toEqual(['like'])
    expect(harness.detail.value.liked).toBe(true)

    // 2. Client-side detail-to-detail navigation (42 -> 99) with in-flight refresh when loaded flips true
    actionMocks.fetchStatus.mockClear()
    let resolveNavStatus!: (value: { liked: boolean, collected: boolean }) => void
    let navSignal: AbortSignal | undefined
    actionMocks.fetchStatus.mockImplementationOnce((_id: string, options?: { signal?: AbortSignal }) => {
      navSignal = options?.signal
      return new Promise<{ liked: boolean, collected: boolean }>((resolve) => {
        resolveNavStatus = resolve
      })
    })

    setMockRoute({ params: { id: '99' }, query: {} })
    harness.detail.value = createTestDetail('99', { liked: false, collected: false })
    harness.loaded.value = false
    await nextTick()

    expect(actionMocks.fetchStatus).toHaveBeenCalledTimes(1)
    expect(actionMocks.fetchStatus).toHaveBeenCalledWith('99', expect.any(Object))

    // Detail finishes loading while fetchArticleActionStatus is still in-flight
    harness.loaded.value = true
    await nextTick()

    expect(actionMocks.fetchStatus).toHaveBeenCalledTimes(1)
    expect(navSignal?.aborted).toBe(false)

    resolveNavStatus({ liked: true, collected: true })
    await flushPromises()
    expect(result.activeKeys.value).toEqual(['like', 'favorite'])
    expect(harness.detail.value.liked).toBe(true)
    expect(harness.detail.value.collected).toBe(true)
    wrapper.unmount()

    // 3. Auth change (guest -> authenticated)
    actionMocks.fetchStatus.mockClear()
    auth.isAuthenticated.value = false
    auth.authToken.value = null
    auth.sessionKey.value = 'guest:0'

    const authHarness = createDomainHarness(createTestDetail('42'), true)
    const authRun = mountComposable(() => useContentDetailPage({
      asyncDataKeyPrefix: 'dedupe-auth',
      mapArticle: article => createTestDetail(String(article.id)),
      useDetail: () => authHarness,
      messages: { notFound: 'Not found' },
      sharePayload: () => null
    }))
    await flushPromises()
    expect(actionMocks.fetchStatus).not.toHaveBeenCalled()

    let authSignal: AbortSignal | undefined
    actionMocks.fetchStatus.mockImplementationOnce(async (_id: string, options?: { signal?: AbortSignal }) => {
      authSignal = options?.signal
      return { liked: false, collected: true }
    })
    auth.isAuthenticated.value = true
    auth.authToken.value = 'jwt'
    auth.sessionKey.value = 'user:2'
    authHarness.loaded.value = false
    await nextTick()
    authHarness.detail.value = createTestDetail('42', { liked: false, collected: false })
    authHarness.loaded.value = true
    await flushPromises()

    expect(actionMocks.fetchStatus).toHaveBeenCalledTimes(1)
    expect(actionMocks.fetchStatus).toHaveBeenCalledWith('42', expect.any(Object))
    expect(authSignal?.aborted).toBe(false)
    expect(authRun.result.activeKeys.value).toEqual(['favorite'])
    expect(authHarness.detail.value.collected).toBe(true)
    authRun.wrapper.unmount()
  })

  it('fetches action status once on client-side initial mount when loaded starts false', async () => {
    auth.isAuthenticated.value = true
    auth.authToken.value = 'jwt'
    auth.sessionKey.value = 'user:1'

    let resolveStatus!: (value: { liked: boolean, collected: boolean }) => void
    let mountSignal: AbortSignal | undefined
    actionMocks.fetchStatus.mockImplementationOnce((_id: string, options?: { signal?: AbortSignal }) => {
      mountSignal = options?.signal
      return new Promise<{ liked: boolean, collected: boolean }>((resolve) => {
        resolveStatus = resolve
      })
    })

    const harness = createDomainHarness(createTestDetail('42', { liked: false, collected: false }), false)
    const { result, wrapper } = mountComposable(() => useContentDetailPage({
      asyncDataKeyPrefix: 'dedupe-client-mount',
      mapArticle: article => createTestDetail(String(article.id)),
      useDetail: () => harness,
      messages: { notFound: 'Not found' },
      sharePayload: () => null
    }))
    await nextTick()

    expect(actionMocks.fetchStatus).toHaveBeenCalledTimes(1)
    harness.loaded.value = true
    await nextTick()

    expect(actionMocks.fetchStatus).toHaveBeenCalledTimes(1)
    expect(mountSignal?.aborted).toBe(false)

    resolveStatus({ liked: true, collected: false })
    await flushPromises()
    expect(result.activeKeys.value).toEqual(['like'])
    wrapper.unmount()
  })
})
