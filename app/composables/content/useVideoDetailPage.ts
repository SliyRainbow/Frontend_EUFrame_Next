import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useVideoDetail } from './useVideoDetail'
import { useContentDetailPage } from './useContentDetailPage'
import { useDanmakuWindow } from './useDanmakuWindow'
import { useVideoAutoplayPreference } from './useVideoAutoplayPreference'
import { useVideoSocket } from './useVideoSocket'
import { useVideoDetailPresentation } from './useVideoDetailPresentation'
import { getOrCreateDeviceId } from '../auth/useDeviceId'
import type { VideoEpisodeDTO } from '../../features/content/model/videoDetail'
import { mapContentArticleToVideoDetail, playerForEpisode } from '../../features/content/presentation/videoDetail'
import { richTextToPlainText } from '../../features/content/presentation/richTextSanitizer'

export function useVideoDetailPage() {
  const { t } = useI18n()
  const config = useRuntimeConfig()
  const wsBase = computed(() => {
    const value = typeof config.public.wsBase === 'string' ? config.public.wsBase.trim() : ''
    return value || undefined
  })

  const {
    id: articleId,
    apiBase,
    session,
    isAuthenticated,
    openAuthDialog,
    siteSettings,
    detail,
    loaded,
    error,
    refreshInitialDetail,
    isRatingRestricted,
    pageMounted,
    commentsPending,
    recommendationsPending,
    commentsError,
    recommendationsError,
    retrySection,
    loadDeferred,
    commentHasMore,
    targetCommentId,
    activeKeys: activeActionKeys,
    busyKeys,
    actionCount,
    initializeActions,
    refreshActions,
    handleAction,
    commentSubmitting,
    commentLoadingMore,
    commentLikingIds,
    commentExpandingIds,
    commentPinningIds,
    commentEditingIds,
    expandCommentChildren,
    commentTotalCount,
    commentSort,
    submitComment: handleCommentSubmit,
    loadMoreComments: handleLoadMoreComments,
    handleCommentSortChange,
    toggleCommentLike: handleCommentLike,
    deleteComment: handleCommentDelete,
    handleCommentEdit,
    handleCommentPin,
    followBusy,
    isAuthorSelf,
    composeDisabled,
    handleFollowToggle,
    handleDirectMessage,
    handleComposeArticle,
    handleViewUserCenter,
    handleViewAuthor,
    handleViewUser
  } = useContentDetailPage({
    asyncDataKeyPrefix: 'video-detail',
    mapArticle: (article, currentLocale) => mapContentArticleToVideoDetail(article, [], currentLocale),
    useDetail: (id, detailOptions) => useVideoDetail(id, {
      ...detailOptions,
      danmakuFetcher: async () => []
    }),
    messages: {
      notFound: () => t('video.detail.notFound')
    },
    interactionArticleId: 'route',
    sharePayload: (current, isLoaded) => isLoaded
      ? {
          kind: 'VIDEO',
          title: current.title,
          coverUrl: current.player.posterUrl || null,
          authorName: current.author.nickname,
          authorAvatarUrl: current.author.avatarUrl,
          metaBadge: current.episodes.length > 1
            ? `${current.episodes.length}P`
            : (current.player.duration && current.player.duration !== '00:00' ? current.player.duration : null),
          summary: current.summary || richTextToPlainText(current.description),
          tags: current.tags,
          publishedAt: current.publishedAt
        }
      : null,
    autoSyncLifecycle: false
  })
  const { authToken } = session
  const playerPanelRef = ref<{
    injectRemoteDanmaku?: (payload: { text: string, color?: string, mode?: 0 | 1 | 2, time?: number }) => void
    getCurrentTime?: () => number
    seek?: (seconds: number) => void
    requestAutoplayNext?: () => void
  } | null>(null)

  const { autoplayNext, setAutoplayNext } = useVideoAutoplayPreference()
  const AUTOPLAY_COUNTDOWN_SECONDS = 5
  const autoplayCountdown = ref<{ episode: VideoEpisodeDTO, remainingSeconds: number } | null>(null)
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

  const ownDanmakuFingerprints: Array<{ text: string, time: number, expireAt: number }> = []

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

  function handleDanmakuSend(payload: { text: string, color: string, mode: 0 | 1 | 2 }) {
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

  function handlePageAction(key: Parameters<typeof handleAction>[0]) {
    handleAction(key)
  }
  const titleLikeCount = computed(() => actionCount('like'))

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

  watch(loaded, (value) => {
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
