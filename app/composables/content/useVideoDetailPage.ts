import { computed, onBeforeUnmount, onMounted, onServerPrefetch, ref, watch } from 'vue'
import { createError, useAsyncData, useI18n, useRequestFetch, useRoute, useRuntimeConfig } from '#imports'
import { useVideoDetail } from './useVideoDetail'
import { useDanmakuWindow } from './useDanmakuWindow'
import { useVideoAutoplayPreference } from './useVideoAutoplayPreference'
import { useArticleActions } from './useArticleActions'
import { useArticleComments } from './useArticleComments'
import { useVideoSocket } from './useVideoSocket'
import { useContentAuthorActions } from './useContentAuthorActions'
import { useVideoDetailPresentation } from './useVideoDetailPresentation'
import { useAuthSession } from '../auth/useAuthSession'
import { useAuthDialog } from '../auth/useAuthDialog'
import { useFeedback } from '../ui/useFeedback'
import { getOrCreateDeviceId } from '../auth/useDeviceId'
import { useSiteSettings } from '../system/useSiteSettings'
import type { FetchVideoDetailOptions, VideoDetailFetcher, VideoEpisodeDTO } from '../../features/content/model/videoDetail'
import { fetchContentArticle } from '../../features/content/api/article'
import {
  fetchArticleActionStatus,
  setArticleCollected,
  setArticleLike
} from '../../features/content/api/articleActions'
import { mapContentArticleToVideoDetail, playerForEpisode } from '../../features/content/presentation/videoDetail'
import { richTextToPlainText } from '../../features/content/presentation/richTextSanitizer'
import { isArticleLoginRequired, isArticleNotFoundError, isArticleRatingRestrictedError, ratingRestrictedErrorPayload } from '../../features/content/api/articleDetail'
import { useViewHistoryRecording } from '../recommendation/useViewHistoryRecording'

export function useVideoDetailPage() {
  const { t, locale } = useI18n()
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
  const { openAuthDialog } = useAuthDialog()
  const feedback = useFeedback()
  const siteSettings = useSiteSettings()
  const apiBase = computed(() => config.public.apiBase as string | undefined)
  const wsBase = computed(() => {
    const value = typeof config.public.wsBase === 'string' ? config.public.wsBase.trim() : ''
    return value || undefined
  })
  const commentCursor = ref<string | null>(null)
  const commentHasMore = ref(true)

  async function fetchPageBase(id: string, options: FetchVideoDetailOptions = {}) {
    const article = await fetchContentArticle(id, {
      baseURL: options.apiBase,
      signal: options.signal,
      fetcher: options.fetcher
    })
    const mapped = mapContentArticleToVideoDetail(article, [], locale.value)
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
        if (isArticleLoginRequired(err)) throw createError({ statusCode: 401, message: t('contentAccess.membersOnly') })
        if (isArticleNotFoundError(err)) throw createError({ statusCode: 404, message: t('video.detail.notFound') })
        // 分级受限要转成带 data.code 的 NuxtError：SSR 序列化只保留 statusCode/message/data，
        // 原始 ApiError 的业务码过不了 hydration，客户端就渲染不出引导界面。
        if (isArticleRatingRestrictedError(err)) throw createError(ratingRestrictedErrorPayload(t('ratingGate.title')))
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
        throw createError({ statusCode: 404, message: t('video.detail.notFound') })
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
    seek?: (seconds: number) => void
    requestAutoplayNext?: () => void
  } | null>(null)

  const { autoplayNext, setAutoplayNext } = useVideoAutoplayPreference()
  const AUTOPLAY_COUNTDOWN_SECONDS = 5
  const autoplayCountdown = ref<{ episode: VideoEpisodeDTO; remainingSeconds: number } | null>(null)
  let autoplayTimer: ReturnType<typeof setInterval> | null = null

  function clearAutoplayTimer() {
    if (autoplayTimer !== null) {
      clearInterval(autoplayTimer)
      autoplayTimer = null
    }
  }

  function cancelAutoplayCountdown() {
    clearAutoplayTimer()
    autoplayCountdown.value = null
  }

  function findNextPlayableEpisode(): VideoEpisodeDTO | null {
    const episodes = detail.value.episodes
    if (episodes.length <= 1) return null
    const activeIndex = episodes.findIndex(episode => episode.active)
    const startIndex = activeIndex >= 0 ? activeIndex + 1 : 1
    for (let i = startIndex; i < episodes.length; i++) {
      const candidate = episodes[i]
      if (candidate?.sourceUrl) return candidate
    }
    return null
  }

  function advanceToEpisode(episode: VideoEpisodeDTO) {
    cancelAutoplayCountdown()
    playerPanelRef.value?.requestAutoplayNext?.()
    handleEpisodeSwitch(episode)
  }

  function handlePlayerEnded() {
    if (!autoplayNext.value) return
    const nextEpisode = findNextPlayableEpisode()
    if (!nextEpisode) return
    cancelAutoplayCountdown()
    autoplayCountdown.value = {
      episode: nextEpisode,
      remainingSeconds: AUTOPLAY_COUNTDOWN_SECONDS
    }
    autoplayTimer = setInterval(() => {
      const current = autoplayCountdown.value
      if (!current) {
        clearAutoplayTimer()
        return
      }
      if (current.remainingSeconds <= 1) {
        advanceToEpisode(current.episode)
        return
      }
      autoplayCountdown.value = {
        ...current,
        remainingSeconds: current.remainingSeconds - 1
      }
    }, 1000)
  }

  function playNextNow() {
    const queued = autoplayCountdown.value?.episode
    if (!queued) return
    advanceToEpisode(queued)
  }

  function handleDanmakuSeek(seconds: number) {
    if (!Number.isFinite(seconds) || seconds < 0) return
    playerPanelRef.value?.seek?.(seconds)
    void danmakuWindow.seek(seconds)
  }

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
      void openAuthDialog('login')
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
    void openAuthDialog(mode === 'register' ? 'register' : 'login')
  }

  function handleEpisodeSwitch(episode: VideoEpisodeDTO) {
    cancelAutoplayCountdown()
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
    sharePayload: () => loaded.value ? {
      kind: 'VIDEO',
      title: detail.value.title,
      coverUrl: detail.value.player.posterUrl || null,
      authorName: detail.value.author.nickname,
      authorAvatarUrl: detail.value.author.avatarUrl,
      metaBadge: detail.value.episodes.length > 1
        ? `${detail.value.episodes.length}P`
        : (detail.value.player.duration && detail.value.player.duration !== '00:00' ? detail.value.player.duration : null),
      summary: detail.value.summary || richTextToPlainText(detail.value.description),
      tags: detail.value.tags,
      publishedAt: detail.value.publishedAt
    } : null,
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
    pinningIds: commentPinningIds,
    editingIds: commentEditingIds,
    expandChildren: expandCommentChildren,
    totalCount: commentTotalCount,
    sort: commentSort,
    submit: handleCommentSubmit,
    loadMore: handleLoadMoreComments,
    changeSort: handleCommentSortChange,
    toggleLike: handleCommentLike,
    removeComment: handleCommentDelete,
    editComment: handleCommentEdit,
    togglePin: handleCommentPin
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
    onLoginRequired: () => { void openAuthDialog('login') },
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
    composeDisabled,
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

  watch(autoplayNext, (enabled) => {
    if (!enabled) cancelAutoplayCountdown()
  })

  watch(articleId, () => {
    cancelAutoplayCountdown()
  })

  onBeforeUnmount(() => {
    pageMounted.value = false
    cancelAutoplayCountdown()
  })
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
    activeEpisodeId: socketRoomId,
    apiBase,
    autoplayNext,
    setAutoplayNext,
    autoplayCountdown,
    handlePlayerEnded,
    cancelAutoplayCountdown,
    playNextNow,
    handleDanmakuSeek,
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
    composeDisabled,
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
    commentLikingIds, commentExpandingIds, commentPinningIds, commentEditingIds, expandCommentChildren,
    commentsPending, commentsError, recommendationsError, retrySection,
    commentSort,
    handleCommentSubmit,
    handleCommentLike,
    handleCommentDelete,
    handleCommentEdit,
    handleCommentPin,
    handleLoadMoreComments,
    handleCommentSortChange,
    handleViewUser
  }
}
