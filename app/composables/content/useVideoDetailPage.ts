import { computed, onMounted, onServerPrefetch, ref, watch } from 'vue'
import { createError, useAsyncData, useI18n, useRequestFetch, useRoute, useRuntimeConfig } from '#imports'
import { useVideoDetail } from './useVideoDetail'
import { useArticleActions } from './useArticleActions'
import { useArticleComments } from './useArticleComments'
import { useVideoSocket } from './useVideoSocket'
import { useContentAuthorActions } from './useContentAuthorActions'
import { useVideoDetailPresentation } from './useVideoDetailPresentation'
import { useAuthSession } from '../auth/useAuthSession'
import { useAuthNavigation } from '../auth/useAuthNavigation'
import { useFeedback } from '../ui/useFeedback'
import { getOrCreateDeviceId } from '../auth/useDeviceId'
import { useSiteSettings } from '../system/useSiteSettings'
import type { FetchVideoDetailOptions, VideoDetailFetcher, VideoEpisodeDTO } from '../../features/content/model/video-detail'
import { fetchContentArticle } from '../../features/content/api/content-article'
import { fetchVideoEpisodeDanmaku } from '../../features/content/api/video-episode-danmaku'
import {
  fetchArticleActionStatus,
  fetchArticleComments,
  setArticleCollected,
  setArticleLike
} from '../../features/content/api/article-actions'
import { mapContentArticleToVideoDetail } from '../../features/content/presentation/content-video-detail'
import { isArticleNotFoundError, isArticleRatingRestrictedError, ratingRestrictedErrorPayload } from '../../features/content/api/article-detail'
import { escapeDanmakuForRender } from '../../utils/sanitizeDanmaku'

export function useVideoDetailPage() {
  const { t } = useI18n()
  const route = useRoute()
  const config = useRuntimeConfig()
  const articleId = computed(() => {
    const raw = (route.params as Record<string, string | string[] | undefined>).id
    const value = Array.isArray(raw) ? raw[0] : raw
    return value && value.length > 0 ? value : ''
  })
  const targetCommentId = computed(() => {
    const raw = (route.query as Record<string, string | string[] | undefined>).comment
    const value = Array.isArray(raw) ? raw[0] : raw
    return value && /^[0-9]+$/.test(value) ? value : ''
  })

  const session = useAuthSession()
  const { authToken, isAuthenticated } = session
  const { goToAuthPage } = useAuthNavigation()
  const feedback = useFeedback()
  const siteSettings = useSiteSettings()
  const apiBase = computed(() => config.public.apiBase as string | undefined)
  const wsBase = computed(() => (config.public.wsBase as string | undefined) || 'http://localhost:8080')
  const episodeByArticle = new Map<string, string>()
  const commentCursor = ref<string | null>(null)
  const commentHasMore = ref(true)

  async function fetchPageBase(id: string, options: FetchVideoDetailOptions = {}) {
    const article = await fetchContentArticle(id, {
      baseURL: options.apiBase,
      signal: options.signal,
      fetcher: options.fetcher as never
    })
    const mapped = mapContentArticleToVideoDetail(article)
    const firstEpisode = mapped.episodes[0]?.id
    if (firstEpisode) episodeByArticle.set(id, firstEpisode)
    return mapped
  }

  async function fetchPageDanmaku(id: string, options: FetchVideoDetailOptions = {}) {
    const episodeId = episodeByArticle.get(id)
    if (!episodeId) return []
    return fetchVideoEpisodeDanmaku(episodeId, { baseURL: options.apiBase, signal: options.signal })
  }

  const requestFetch = import.meta.server ? useRequestFetch() as VideoDetailFetcher : undefined
  const asyncDataKey = computed(() => `video-detail:${articleId.value}`)
  const { data: initialDetail, error: initialError, refresh: refreshInitialDetail } = useAsyncData(
    asyncDataKey,
      async (_nuxtApp: unknown, context: { signal: AbortSignal }) => {
      try {
        return await fetchPageBase(articleId.value, {
          apiBase: apiBase.value,
          fetcher: requestFetch,
          signal: context.signal
        })
      } catch (err) {
        if (isArticleNotFoundError(err)) throw createError({ statusCode: 404, message: '视频资源不存在' })
        // 分级受限要转成带 data.code 的 NuxtError：SSR 序列化只保留 statusCode/message/data，
        // 原始 ApiError 的业务码过不了 hydration，客户端就渲染不出引导界面。
        if (isArticleRatingRestrictedError(err)) throw createError(ratingRestrictedErrorPayload('该内容受内容分级限制'))
        throw err
      }
    },
    { dedupe: 'cancel' }
  )
  const {
    detail,
    error: clientError,
    loaded,
    commentsPending,
    recommendationsPending,
    load,
    loadDeferred
  } = useVideoDetail(articleId, {
    apiBase: apiBase.value,
    initialDetail,
    fetcher: fetchPageBase,
    danmakuFetcher: fetchPageDanmaku,
    commentsFetcher: async (id: string, options: FetchVideoDetailOptions = {}) => {
      const page = await fetchArticleComments(id, {
        apiBase: options.apiBase,
        signal: options.signal
      })
      commentCursor.value = page.nextCursor
      commentHasMore.value = page.hasMore
      return page.items
    },
    autoLoadOnIdChange: false
  })
  watch(detail, (value) => {
    const active = value.episodes.find(episode => episode.active) ?? value.episodes[0]
    if (active) episodeByArticle.set(value.id, active.id)
  }, { immediate: true, deep: true })
  if (import.meta.server) {
    onServerPrefetch(async () => {
      if (!initialDetail.value && !initialError.value) await refreshInitialDetail()
      if (isArticleNotFoundError(initialError.value)) {
        throw createError({ statusCode: 404, message: '视频资源不存在' })
      }
    })
  }
  const error = computed(() => clientError.value ?? initialError.value)
  const isRatingRestricted = computed(() => isArticleRatingRestrictedError(error.value))
  const pageMounted = ref(false)
  async function retryDetail() {
    if (initialError.value) await refreshInitialDetail()
    else await load()
    if (loaded.value) await loadDeferred()
  }

  const playerPanelRef = ref<{
    injectRemoteDanmaku?: (payload: { text: string; color?: string; mode?: 0 | 1 | 2; time?: number }) => void
    getCurrentTime?: () => number
  } | null>(null)

  const socketRoomId = computed(() => {
    return detail.value.episodes.find(episode => episode.active)?.id ?? detail.value.episodes[0]?.id ?? ''
  })
  const { watching, connect: connectSocket, disconnect: disconnectSocket, sendDanmaku } = useVideoSocket(socketRoomId, {
    wsBase: wsBase.value,
    apiBase: apiBase.value,
    authToken: authToken.value ?? undefined,
    getAuthToken: () => authToken.value,
    deviceId: getOrCreateDeviceId() ?? undefined,
    onDanmaku: (msg) => {
      if (consumeOwnDanmakuFingerprint(msg.text, msg.time)) return
      playerPanelRef.value?.injectRemoteDanmaku?.({
        text: msg.text,
        color: msg.color,
        mode: msg.mode,
        time: msg.time
      })
    }
  })

  const ownDanmakuFingerprints: Array<{ text: string; time: number; expireAt: number }> = []

  function rememberOwnDanmaku(text: string, time: number) {
    const now = Date.now()
    for (let i = ownDanmakuFingerprints.length - 1; i >= 0; i--) {
      if (ownDanmakuFingerprints[i]!.expireAt < now) ownDanmakuFingerprints.splice(i, 1)
    }
    ownDanmakuFingerprints.push({ text, time, expireAt: now + 5000 })
  }

  function consumeOwnDanmakuFingerprint(text: string, time: number): boolean {
    const now = Date.now()
    for (let i = 0; i < ownDanmakuFingerprints.length; i++) {
      const fp = ownDanmakuFingerprints[i]!
      if (fp.expireAt < now) continue
      if (fp.text === text && Math.abs(fp.time - time) < 0.5) {
        ownDanmakuFingerprints.splice(i, 1)
        return true
      }
    }
    return false
  }

  function handleDanmakuSend(payload: { text: string; color: string; mode: 0 | 1 | 2 }) {
    const text = payload.text.trim()
    if (!text) return
    if (!isAuthenticated.value) {
      void goToAuthPage('login')
      return
    }
    const time = playerPanelRef.value?.getCurrentTime?.() ?? 0
    rememberOwnDanmaku(escapeDanmakuForRender(text), time)
    try {
      sendDanmaku({ text, time, color: payload.color, mode: payload.mode })
    } catch (err) {
      if (typeof console !== 'undefined') {
        console.warn('[VideoDetailPage] 弹幕发送失败：', err)
      }
    }
  }

  function handleRequestAuth(mode: 'login' | 'register') {
    void goToAuthPage(mode === 'register' ? 'register' : 'login')
  }

  async function handleEpisodeSwitch(episode: VideoEpisodeDTO) {
    if (!episode.sourceUrl || episode.active) return
    detail.value.episodes = detail.value.episodes.map((ep) => ({
      ...ep,
      active: ep.id === episode.id
    }))
    detail.value.player = {
      ...detail.value.player,
      sourceUrl: episode.sourceUrl
    }
    episodeByArticle.set(articleId.value, episode.id)
    detail.value = {
      ...detail.value,
      danmaku: [],
      player: { ...detail.value.player, danmakuCount: 0 }
    }
    try {
      const danmaku = await fetchVideoEpisodeDanmaku(episode.id, { baseURL: apiBase.value })
      if (!detail.value.episodes.find(item => item.id === episode.id)?.active) return
      detail.value = {
        ...detail.value,
        danmaku,
        player: { ...detail.value.player, danmakuCount: danmaku.length }
      }
    } catch (err) {
      if (typeof console !== 'undefined') console.warn('[VideoDetailPage] 分集弹幕加载失败：', err)
    }
  }

  const actions = computed({ get: () => detail.value.actions, set: value => { detail.value.actions = value } })
  const { activeKeys: activeActionKeys, busyKeys, actionCount, bumpActionCount, initialize: initializeActions, refresh: refreshActions, handleAction } = useArticleActions({
    articleId,
    actions,
    isAuthenticated,
    apiBase,
    initialStatus: () => ({ liked: detail.value.liked, collected: detail.value.collected }),
    onStatusChange: status => { detail.value.liked = status.liked; detail.value.collected = status.collected },
    title: () => detail.value.title,
    services: {
      fetchStatus: fetchArticleActionStatus,
      setLike: setArticleLike,
      setCollect: setArticleCollected
    }
  })
  function handlePageAction(key: Parameters<typeof handleAction>[0]) {
    handleAction(key)
  }
  const titleLikeCount = computed(() => actionCount('like'))
  const comments = computed({ get: () => detail.value.comments, set: value => { detail.value.comments = value } })
  const commentCount = computed(() => {
    const count = Number(actionCount('comment'))
    return Number.isFinite(count) ? count : detail.value.comments.length
  })
  const {
    submitting: commentSubmitting,
    loadingMore: commentLoadingMore,
    likingIds: commentLikingIds,
    totalCount: commentTotalCount,
    sort: commentSort,
    submit: handleCommentSubmit,
    loadMore: handleLoadMoreComments,
    changeSort: handleCommentSortChange,
    toggleLike: handleCommentLike
  } = useArticleComments({
    articleId,
    comments,
    cursor: commentCursor,
    hasMore: commentHasMore,
    apiBase,
    isAuthenticated,
    allowCreation: () => siteSettings.settings.value.content.allowComments,
    count: commentCount,
    onLoginRequired: () => { void goToAuthPage('login') },
    onCountChange: delta => bumpActionCount('comment', delta),
    onSubmitSuccess: () => feedback.success(t('feedback.actions.commentPosted')),
    onError: error => feedback.error(error instanceof Error ? error : t('feedback.actions.commentFailed')),
    onCommentsClosed: () => siteSettings.refresh()
  })

  const {
    followBusy,
    isAuthorSelf,
    handleFollowToggle,
    handleDirectMessage,
    handleComposeArticle,
    handleViewUserCenter,
    handleViewAuthor,
    handleViewUser
  } = useContentAuthorActions(detail, apiBase)

  const {
    hasTitle,
    hasAuthor,
    hasEpisodes,
    hasRecommendations,
    hasPromotion,
    hasDescription,
    showSkeleton,
    showErrorState,
    errorMessage
  } = useVideoDetailPresentation(detail, loaded, error)

  onMounted(async () => {
    pageMounted.value = true
    void loadDeferred()
    if (isAuthenticated.value && !authToken.value) {
      await session.ensureWebSocketTicket()
    }
    void connectSocket()
    if (loaded.value) initializeActions()
    void refreshActions()
  })

  watch(loaded, value => {
    if (!value) return
    initializeActions()
    if (pageMounted.value) void loadDeferred()
  })

  watch(authToken, async (next, prev) => {
    if (next === prev) return
    if (!prev) return  // 首次填充 token，让 onMounted 的 connect 自然进行
    try {
      await disconnectSocket()
    } catch (_e) {
      // Reconnection still proceeds even if the previous socket is already closed.
    }
    void connectSocket()
  })

  return {
    t,
    detail,
    activeActionKeys,
    busyKeys,
    showSkeleton,
    handlePageAction,
    showErrorState,
    errorMessage,
    isRatingRestricted,
    retryDetail,
    hasTitle,
    titleLikeCount,
    playerPanelRef,
    watching,
    isAuthenticated,
    siteSettings,
    handleDanmakuSend,
    handleRequestAuth,
    hasAuthor,
    followBusy,
    isAuthorSelf,
    handleFollowToggle,
    handleDirectMessage,
    handleComposeArticle,
    handleViewUserCenter,
    handleViewAuthor,
    hasEpisodes,
    handleEpisodeSwitch,
    hasDescription,
    hasRecommendations,
    recommendationsPending,
    commentTotalCount,
    commentSubmitting,
    commentHasMore,
    commentLoadingMore,
    targetCommentId,
    commentLikingIds,
    commentsPending,
    commentSort,
    handleCommentSubmit,
    handleCommentLike,
    handleLoadMoreComments,
    handleCommentSortChange,
    handleViewUser,
    hasPromotion
  }
}
