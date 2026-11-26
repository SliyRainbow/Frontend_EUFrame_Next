import { computed, onBeforeUnmount, onMounted, onServerPrefetch, ref, watch } from 'vue'
import { createError, useAsyncData, useI18n, useRequestFetch, useRoute, useRuntimeConfig } from '#imports'
import { useVideoDetail } from './useVideoDetail'
import { useDanmakuWindow } from './useDanmakuWindow'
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
import {
  fetchArticleActionStatus,
  setArticleCollected,
  setArticleLike
} from '../../features/content/api/article-actions'
import { mapContentArticleToVideoDetail, playerForEpisode } from '../../features/content/presentation/content-video-detail'
import { isArticleLoginRequired, isArticleNotFoundError, isArticleRatingRestrictedError, ratingRestrictedErrorPayload } from '../../features/content/api/article-detail'
import { useViewHistoryRecording } from '../recommendation/useViewHistoryRecording'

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
  const commentCursor = ref<string | null>(null)
  const commentHasMore = ref(true)

  async function fetchPageBase(id: string, options: FetchVideoDetailOptions = {}) {
    const article = await fetchContentArticle(id, {
      baseURL: options.apiBase,
      signal: options.signal,
      fetcher: options.fetcher
    })
    const mapped = mapContentArticleToVideoDetail(article)
    return mapped
  }

  const requestFetch = import.meta.server ? useRequestFetch() as VideoDetailFetcher : undefined
  const asyncDataKey = computed(() => `video-detail:${articleId.value}:${session.sessionKey.value}`)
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
        if (isArticleLoginRequired(err)) throw createError({ statusCode: 401, message: '请登录后阅读该作品' })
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
    commentsPending, commentsError, recommendationsError, retrySection,
    recommendationsPending,
    loadDeferred
  } = useVideoDetail(articleId, {
    apiBase: apiBase.value,
    initialDetail,
    viewerKey: session.sessionKey,
    fetcher: fetchPageBase,
    danmakuFetcher: async () => [],
    commentPagination: { cursor: commentCursor, hasMore: commentHasMore },
    autoLoadOnIdChange: false
  })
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
  useViewHistoryRecording(() => loaded.value && !isRatingRestricted.value ? detail.value.id : null)
  const pageMounted = ref(false)
  const playerPanelRef = ref<{
    injectRemoteDanmaku?: (payload: { text: string; color?: string; mode?: 0 | 1 | 2; time?: number }) => void
    getCurrentTime?: () => number
  } | null>(null)

  const socketRoomId = computed(() => {
    return detail.value.episodes.find(episode => episode.active)?.id ?? detail.value.episodes[0]?.id ?? ''
  })
  const danmakuWindow = useDanmakuWindow(socketRoomId, { baseURL: apiBase.value })
  const { watching, connect: connectSocket, disconnect: disconnectSocket, sendDanmaku } = useVideoSocket(socketRoomId, {
    wsBase: wsBase.value,
    apiBase: apiBase.value,
    authToken: authToken.value ?? undefined,
    getAuthToken: () => authToken.value,
    prepareAuthToken: async () => {
      if (!isAuthenticated.value) return null
      const expected = session.sessionKey.value
      const ticket = await session.ensureWebSocketTicket()
      if (expected !== session.sessionKey.value) throw new DOMException('Session changed', 'AbortError')
      if (!ticket) throw new Error('WebSocket ticket is unavailable')
      return ticket
    },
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
    rememberOwnDanmaku(text, time)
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

  function handleEpisodeSwitch(episode: VideoEpisodeDTO) {
    if (!episode.sourceUrl || episode.active) return
    detail.value = {
      ...detail.value,
      episodes: detail.value.episodes.map(ep => ({ ...ep, active: ep.id === episode.id })),
      danmaku: [],
      player: { ...playerForEpisode(detail.value.player, episode), danmakuCount: 0 }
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
    expandingIds: commentExpandingIds,
    expandChildren: expandCommentChildren,
    totalCount: commentTotalCount,
    sort: commentSort,
    submit: handleCommentSubmit,
    loadMore: handleLoadMoreComments,
    changeSort: handleCommentSortChange,
    toggleLike: handleCommentLike
  } = useArticleComments({
    targetCommentId, commentsReady: () => loaded.value && !commentsPending.value,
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
    onSubmitSuccess: ({ pending }) => {
      feedback.success(t(pending ? 'feedback.actions.commentPendingReview' : 'feedback.actions.commentPosted'))
      if (!pending) void refreshInitialDetail()
    },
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
    showSkeleton
  } = useVideoDetailPresentation(detail, loaded)

  onMounted(() => {
    pageMounted.value = true
    void loadDeferred()
    void connectSocket()
    if (loaded.value) initializeActions()
    void refreshActions()
  })

  watch(loaded, value => {
    if (!value) return
    initializeActions()
    if (pageMounted.value) void loadDeferred()
  })

  onBeforeUnmount(() => { pageMounted.value = false })
  watch(session.sessionKey, async () => {
    if (!pageMounted.value) return
    const expected = session.sessionKey.value
    await disconnectSocket()
    if (!pageMounted.value || expected !== session.sessionKey.value) return
    void connectSocket()
  })

  return {
    t,
    detail,
    activeActionKeys,
    busyKeys,
    showSkeleton,
    handlePageAction,
    loaded, error, refreshInitialDetail,
    isRatingRestricted,
    hasTitle,
    titleLikeCount,
    playerPanelRef,
    windowDanmaku: danmakuWindow.items,
    handlePlaybackTime: danmakuWindow.seek,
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
    commentLikingIds, commentExpandingIds, expandCommentChildren,
    commentsPending, commentsError, recommendationsError, retrySection,
    commentSort,
    handleCommentSubmit,
    handleCommentLike,
    handleLoadMoreComments,
    handleCommentSortChange,
    handleViewUser,
    hasPromotion
  }
}
