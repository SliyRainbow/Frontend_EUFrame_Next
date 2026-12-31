import { computed, onMounted, onServerPrefetch, ref, toValue, watch, type ComputedRef, type MaybeRefOrGetter, type Ref } from 'vue'
import { createError, useAsyncData, useI18n, useRequestFetch, useRoute, useRuntimeConfig } from '#imports'
import { useArticleActions } from './useArticleActions'
import { useArticleComments, type CommentPagination } from './useArticleComments'
import { useContentAuthorActions } from './useContentAuthorActions'
import { useAuthSession } from '../auth/useAuthSession'
import { useAuthDialog } from '../auth/useAuthDialog'
import { useFeedback } from '../ui/useFeedback'
import { useSiteSettings } from '../system/useSiteSettings'
import { useSeo, type SeoOptions } from '../ui/useSeo'
import type { SharePosterPayload } from '../ui/useSharePoster'
import { useViewHistoryRecording, type ViewHistoryRecordingOptions } from '../recommendation/useViewHistoryRecording'
import { fetchContentArticle } from '../../features/content/api/article'
import type { ContentArticleDetail } from '../../features/content/model/article'
import {
  isArticleLoginRequired,
  isArticleNotFoundError,
  isArticleRatingRestrictedError,
  ratingRestrictedErrorPayload,
  type ArticleActionView,
  type ArticleAuthorView,
  type ArticleCommentView,
  type ArticleDetailFetcher,
  type FetchArticleDetailOptions
} from '../../features/content/api/articleDetail'
import {
  fetchArticleActionStatus,
  setArticleCollected,
  setArticleLike
} from '../../features/content/api/articleActions'

export interface ContentDetailPageModel {
  id: string
  title: string
  liked: boolean
  collected: boolean
  actions: ArticleActionView[]
  comments: ArticleCommentView[]
  author: ArticleAuthorView
}

export interface ContentDetailPageUseDetailOptions<T> {
  apiBase: string | undefined
  initialDetail: Ref<T | undefined>
  viewerKey: Ref<string>
  fetcher: (articleId: string, options?: FetchArticleDetailOptions) => Promise<T>
  commentPagination: CommentPagination
  autoLoadOnIdChange: false
}

export interface ContentDetailPageDomainState<T> {
  detail: Ref<T>
  loaded: Ref<boolean>
  error: Ref<unknown>
  commentsPending: Ref<boolean>
  recommendationsPending: Ref<boolean>
  commentsError: Ref<unknown>
  recommendationsError: Ref<unknown>
  retrySection: (key: string) => Promise<void>
  loadDeferred: () => Promise<void>
}

export interface ContentDetailPageMessages {
  loginRequired?: MaybeRefOrGetter<string>
  notFound: MaybeRefOrGetter<string>
  ratingRestricted?: MaybeRefOrGetter<string>
}

export interface ContentDetailPageCommentCountSync<T> {
  get: (detail: T) => number
  update: (detail: T, delta: number) => void
}

export interface UseContentDetailPageOptions<T extends ContentDetailPageModel> {
  /** Key prefix for useAsyncData, e.g. 'gallery-detail'. */
  asyncDataKeyPrefix: string
  /** Maps the raw ContentArticleDetail and active locale into the domain detail DTO. */
  mapArticle: (article: ContentArticleDetail, locale: string) => T
  /** Caller-supplied domain detail composable factory so domain composables and mocks remain decoupled. */
  useDetail: (
    id: ComputedRef<string>,
    options: ContentDetailPageUseDetailOptions<T>
  ) => ContentDetailPageDomainState<T>
  /** Explicit error message getters for SSR 401, 404, and rating-restricted error translation. */
  messages: ContentDetailPageMessages
  /** Optional i18n prefix passed to useContentAuthorActions (defaults to 'video.detail'). */
  authorI18nPrefix?: string
  /** Builds the share poster payload for useArticleActions. */
  sharePayload: (detail: T, loaded: boolean) => SharePosterPayload | null
  /**
   * Optional comment count synchronization for models that maintain a numeric `commentCount` field
   * (gallery, game, literature). When omitted, comment count falls back to `actionCount('comment')`
   * and mutations only bump the action count (music, video).
   */
  commentCount?: ContentDetailPageCommentCountSync<T>
  /**
   * Controls which article ID source is passed to useArticleActions and useArticleComments.
   * Defaults to 'detail' (`() => detail.value.id`); video uses 'route' (`id`).
   */
  interactionArticleId?: 'detail' | 'route'
  /** Optional view history recording options (e.g. music's `playing` callback). */
  viewHistoryOptions?: (detail: Ref<T>) => ViewHistoryRecordingOptions
  /** Optional SEO options builder; omit to skip registering useSeo (e.g. video). */
  seo?: (detail: Ref<T>) => SeoOptions
  /**
   * Registers onMounted, watch(loaded), and watch(isAuthenticated) to synchronize action status
   * and deferred sections when enabled (default true). Set to false when the caller owns its
   * own lifecycle ordering (e.g. video socket + action refresh timing).
   */
  autoSyncLifecycle?: boolean
  /** Internal testing escape hatch to exercise SSR-only hooks outside a real Nitro server bundle. */
  isServer?: boolean
}

/**
 * Shared orchestration composable for all five content detail pages (gallery, game, literature,
 * music, and video): route parameter parsing, SSR base fetch + error translation, onServerPrefetch
 * 404 propagation, actions, comments, author actions, view history recording, optional SEO, and
 * deferred-section lifecycle synchronization.
 */
export function useContentDetailPage<T extends ContentDetailPageModel>(
  options: UseContentDetailPageOptions<T>
) {
  const { t, locale } = useI18n()
  const route = useRoute()
  const config = useRuntimeConfig()
  const session = useAuthSession()
  const { isAuthenticated, sessionKey } = session
  const { openAuthDialog } = useAuthDialog()
  const feedback = useFeedback()
  const siteSettings = useSiteSettings()
  const apiBase = computed(() => config.public.apiBase as string | undefined)
  const id = computed(() => {
    const raw = (route.params as Record<string, string | string[] | undefined>).id
    const value = Array.isArray(raw) ? raw[0] : raw
    return value && value.length > 0 ? String(value) : ''
  })
  const targetCommentId = computed(() => {
    const raw = (route.query as Record<string, string | string[] | undefined>).comment
    const value = Array.isArray(raw) ? raw[0] : raw
    return value && /^[0-9]+$/.test(value) ? value : ''
  })
  const isServer = Boolean(options.isServer ?? import.meta.server)
  const requestFetch = isServer ? useRequestFetch() as ArticleDetailFetcher : undefined

  async function fetchPageBase(articleId: string, fetchOptions: FetchArticleDetailOptions = {}): Promise<T> {
    const article = await fetchContentArticle(articleId, {
      baseURL: fetchOptions.apiBase,
      signal: fetchOptions.signal,
      fetcher: fetchOptions.fetcher
    })
    return options.mapArticle(article, locale.value)
  }

  const asyncDataKey = computed(() => `${options.asyncDataKeyPrefix}:${id.value}:${sessionKey.value}`)
  const { data: initialDetail, error: initialError, refresh: refreshInitialDetail } = useAsyncData(
    asyncDataKey,
    async (_nuxtApp, context) => {
      try {
        return await fetchPageBase(id.value, {
          apiBase: apiBase.value,
          fetcher: requestFetch,
          signal: context.signal
        })
      } catch (err) {
        if (isArticleLoginRequired(err)) {
          throw createError({ statusCode: 401, message: toValue(options.messages.loginRequired) ?? t('contentAccess.membersOnly') })
        }
        if (isArticleNotFoundError(err)) {
          throw createError({ statusCode: 404, message: toValue(options.messages.notFound) })
        }
        // 分级受限要转成带 data.code 的 NuxtError：SSR 序列化只保留 statusCode/message/data，
        // 原始 ApiError 的业务码过不了 hydration，客户端就渲染不出引导界面。
        if (isArticleRatingRestrictedError(err)) {
          throw createError(ratingRestrictedErrorPayload(toValue(options.messages.ratingRestricted) ?? t('ratingGate.title')))
        }
        throw err
      }
    },
    { dedupe: 'cancel' }
  )

  const commentCursor = ref<string | null>(null)
  const commentHasMore = ref(true)
  const {
    detail,
    loaded,
    commentsPending,
    recommendationsPending,
    commentsError,
    recommendationsError,
    retrySection,
    error: clientError,
    loadDeferred
  } = options.useDetail(id, {
    apiBase: apiBase.value,
    initialDetail,
    viewerKey: sessionKey,
    fetcher: fetchPageBase,
    commentPagination: { cursor: commentCursor, hasMore: commentHasMore },
    autoLoadOnIdChange: false
  })

  if (isServer) {
    onServerPrefetch(async () => {
      if (!initialDetail.value && !initialError.value) await refreshInitialDetail()
      if (isArticleNotFoundError(initialError.value)) {
        throw createError({ statusCode: 404, message: toValue(options.messages.notFound) })
      }
    })
  }

  const error = computed(() => clientError.value ?? initialError.value)
  const isRatingRestricted = computed(() => isArticleRatingRestrictedError(error.value))
  const showSkeleton = computed(() => !loaded.value)
  const hasAuthor = computed(() => Boolean(detail.value.author.id))
  const pageMounted = ref(false)

  useViewHistoryRecording(
    () => loaded.value && !isRatingRestricted.value ? detail.value.id : null,
    options.viewHistoryOptions?.(detail)
  )

  const interactionId = options.interactionArticleId === 'route' ? id : () => detail.value.id
  const actions = computed({ get: () => detail.value.actions, set: (value) => { detail.value.actions = value } })
  const {
    activeKeys,
    busyKeys,
    actionCount,
    bumpActionCount,
    initialize: initializeActions,
    refresh: refreshActions,
    handleAction
  } = useArticleActions({
    articleId: interactionId,
    actions,
    isAuthenticated,
    apiBase,
    initialStatus: () => ({ liked: detail.value.liked, collected: detail.value.collected }),
    onStatusChange: (status) => { detail.value.liked = status.liked; detail.value.collected = status.collected },
    title: () => detail.value.title,
    sharePayload: () => options.sharePayload(detail.value, loaded.value),
    services: {
      fetchStatus: fetchArticleActionStatus,
      setLike: setArticleLike,
      setCollect: setArticleCollected
    }
  })

  const comments = computed({ get: () => detail.value.comments, set: (value) => { detail.value.comments = value } })
  const commentCount = options.commentCount
    ? () => options.commentCount!.get(detail.value)
    : computed(() => {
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
    submit: submitComment,
    loadMore: loadMoreComments,
    changeSort: handleCommentSortChange,
    toggleLike: toggleCommentLike,
    removeComment: deleteComment,
    editComment: handleCommentEdit,
    togglePin: handleCommentPin
  } = useArticleComments({
    targetCommentId,
    commentsReady: () => loaded.value && !commentsPending.value,
    articleId: interactionId,
    comments,
    cursor: commentCursor,
    hasMore: commentHasMore,
    apiBase,
    isAuthenticated,
    allowCreation: () => siteSettings.settings.value.content.allowComments,
    count: commentCount,
    onLoginRequired: () => { void openAuthDialog('login') },
    onCountChange: (delta) => {
      options.commentCount?.update(detail.value, delta)
      bumpActionCount('comment', delta)
    },
    onSubmitSuccess: ({ pending }) => {
      feedback.success(t(pending ? 'feedback.actions.commentPendingReview' : 'feedback.actions.commentPosted'))
      if (!pending) void refreshInitialDetail()
    },
    onError: value => feedback.error(value instanceof Error ? value : t('feedback.actions.commentFailed')),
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
  } = useContentAuthorActions(detail, apiBase, options.authorI18nPrefix)

  if (options.seo) {
    useSeo(options.seo(detail))
  }

  if (options.autoSyncLifecycle !== false) {
    onMounted(() => {
      pageMounted.value = true
      void loadDeferred()
    })
    watch(loaded, (value) => {
      if (!value) return
      initializeActions()
      void refreshActions()
      if (pageMounted.value) void loadDeferred()
    }, { immediate: true })
    watch(isAuthenticated, () => {
      if (loaded.value) void refreshActions()
    })
  }

  return {
    t,
    locale,
    id,
    apiBase,
    session,
    isAuthenticated,
    openAuthDialog,
    siteSettings,
    detail,
    loaded,
    error,
    initialDetail,
    initialError,
    refreshInitialDetail,
    isRatingRestricted,
    showSkeleton,
    hasAuthor,
    pageMounted,
    commentsPending,
    recommendationsPending,
    commentsError,
    recommendationsError,
    retrySection,
    loadDeferred,
    commentCursor,
    commentHasMore,
    targetCommentId,
    activeKeys,
    busyKeys,
    actionCount,
    bumpActionCount,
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
    submitComment,
    loadMoreComments,
    handleCommentSortChange,
    toggleCommentLike,
    deleteComment,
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
  }
}
