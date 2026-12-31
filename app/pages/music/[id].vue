<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { computed, onMounted, onServerPrefetch, ref, watch } from 'vue'
import { createError, useAsyncData, useI18n, useRequestFetch, useRoute, useRuntimeConfig } from '#imports'
import { useMusicDetail } from '../../composables/content/useMusicDetail'
import { useMusicPlayer } from '../../composables/music/useMusicPlayer'
import type { AudioPlayerController } from '../../composables/music/useAudioPlayer'
import { useArticleActions } from '../../composables/content/useArticleActions'
import { useArticleComments } from '../../composables/content/useArticleComments'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useAuthDialog } from '../../composables/auth/useAuthDialog'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { useContentAuthorActions } from '../../composables/content/useContentAuthorActions'
import { useSeo } from '../../composables/ui/useSeo'
import { richTextToPlainText } from '../../features/content/presentation/richTextSanitizer'
import type { MusicDetailDTO } from '../../features/content/model/musicDetail'
import { isArticleLoginRequired, isArticleNotFoundError, isArticleRatingRestrictedError, ratingRestrictedErrorPayload, type FetchArticleDetailOptions, type ArticleDetailFetcher } from '../../features/content/api/articleDetail'
import { fetchContentArticle } from '../../features/content/api/article'
import {
  fetchArticleActionStatus,
  setArticleCollected,
  setArticleLike
} from '../../features/content/api/articleActions'
import { mapContentArticleToMusicDetail } from '../../features/content/presentation/musicDetail'
import MusicPlayer from '../../components/content/music/MusicPlayer.vue'
import AuthorCompactBar from '../../components/content/detail/AuthorCompactBar.vue'
import AuthorProfileCard from '../../components/content/detail/AuthorProfileCard.vue'
import CommentPanel from '../../components/content/detail/CommentPanel.vue'
import ReportDialog from '../../components/moderation/ReportDialog.vue'
import { useReportDialog } from '../../composables/moderation/useReportDialog'
import { useContentDownload } from '../../composables/content/useContentDownload'
import ContentDownloadDialog from '../../components/content/detail/ContentDownloadDialog.vue'
import ContentRecommendationList from '../../components/content/detail/ContentRecommendationList.vue'
import ContentDescription from '../../components/content/detail/ContentDescription.vue'
import ArticleActionRail from '../../components/content/common/ArticleActionRail.vue'
import ContentDetailLayout from '../../components/content/detail/ContentDetailLayout.vue'
import ContentDetailHeader from '../../components/content/detail/ContentDetailHeader.vue'
import ContentTagList from '../../components/content/detail/ContentTagList.vue'
import ContentTaxonomyList from '../../components/content/detail/ContentTaxonomyList.vue'
import ContentRatingGate from '../../components/content/detail/ContentRatingGate.vue'
import { useViewHistoryRecording } from '../../composables/recommendation/useViewHistoryRecording'

const { t, locale } = useI18n(), route = useRoute(), config = useRuntimeConfig()
const { isAuthenticated, sessionKey } = useAuthSession()
const { openAuthDialog } = useAuthDialog()
const feedback = useFeedback()
const siteSettings = useSiteSettings()
const apiBase = computed(() => config.public.apiBase as string | undefined)
const id = computed(() => String(Array.isArray(route.params.id) ? route.params.id[0] : route.params.id ?? ''))
const commentCursor = ref<string | null>(null)
const commentHasMore = ref(true)
const targetCommentId = computed(() => {
  const raw = (route.query as Record<string, string | string[] | undefined>).comment
  const value = Array.isArray(raw) ? raw[0] : raw
  return value && /^[0-9]+$/.test(value) ? value : ''
})
const requestFetch = import.meta.server ? useRequestFetch() as ArticleDetailFetcher : undefined
async function fetchPageBase(articleId: string, options: FetchArticleDetailOptions = {}): Promise<MusicDetailDTO> {
  return mapContentArticleToMusicDetail(await fetchContentArticle(articleId, {
    baseURL: options.apiBase,
    signal: options.signal,
    fetcher: options.fetcher
  }), locale.value)
}
const asyncDataKey = computed(() => `music-detail:${id.value}:${sessionKey.value}`)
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
      if (isArticleLoginRequired(err)) throw createError({ statusCode: 401, message: t('contentAccess.membersOnly') })
      if (isArticleNotFoundError(err)) throw createError({ statusCode: 404, message: t('music.detail.notFound') })
      if (isArticleRatingRestrictedError(err)) throw createError(ratingRestrictedErrorPayload('music.detail.ratingRestricted'))
      throw err
    }
  },
  { dedupe: 'cancel' }
)
const { detail, loaded, commentsPending, recommendationsPending, commentsError, recommendationsError, retrySection, error: clientError, loadDeferred } = useMusicDetail(id, {
  apiBase: apiBase.value,
  initialDetail,
  viewerKey: sessionKey,
  fetcher: fetchPageBase,
  commentPagination: { cursor: commentCursor, hasMore: commentHasMore },
  autoLoadOnIdChange: false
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
} = useContentAuthorActions(detail, apiBase, 'music.detail')
if (import.meta.server) {
  onServerPrefetch(async () => {
    if (!initialDetail.value && !initialError.value) await refreshInitialDetail()
    if (isArticleNotFoundError(initialError.value)) {
      throw createError({ statusCode: 404, message: t('music.detail.notFound') })
    }
  })
}
const error = computed(() => clientError.value ?? initialError.value)
const isRatingRestricted = computed(() => isArticleRatingRestrictedError(error.value))
const pageMounted = ref(false)
// 全局播放器：离开本页继续播放（迷你条常驻）。进入/刷新详情页时把当前
// 作品的队列预装载进全局队列，面板上的播放按钮直接接管全局播放。
const musicRuntime = useMusicPlayer()
const player = musicRuntime.player
// 放着这首切到别的标签页接着听，也算在听
useViewHistoryRecording(() => loaded.value && !isRatingRestricted.value ? detail.value.id : null, {
  playing: () => player.playing.value && musicRuntime.meta.value?.articleId === detail.value.id
})

function ensurePageQueue() {
  if (!loaded.value || !detail.value.audioSources.length) return
  musicRuntime.ensureQueue(detail.value)
}

watch(
  () => [detail.value.author.id, detail.value.author.nickname, detail.value.author.avatarUrl],
  () => {
    if (loaded.value && musicRuntime.meta.value?.articleId === detail.value.id) {
      musicRuntime.ensureQueue(detail.value)
    }
  }
)

/** 全屏播放这部作品：全站播放器放着别的作品时先换成这部（不自动开始放） */
function openFullPlayer() {
  ensurePageQueue()
  musicRuntime.immersiveOpen.value = true
}

const pagePlayer = computed<AudioPlayerController>(() => ({
  ...player,
  toggle: async () => {
    ensurePageQueue()
    await player.toggle()
  },
  playIndex: async (index: number) => {
    ensurePageQueue()
    await player.playIndex(index)
  },
  selectTrack: (trackId: string) => {
    ensurePageQueue()
    player.selectTrack(trackId)
  }
}))

const showSkeleton = computed(() => !loaded.value)
const hasTitle = computed(() => detail.value.title.trim().length > 0)
// 正在放本作品的哪一首就显示哪一首的歌词，那一首没有就不显示；全局播放器放着别的作品时，面板显示本作品第一首
const activeLyrics = computed(() => {
  const playingHere = detail.value.audioSources.some(track => track.id === player.activeId.value)
  return playingHere ? detail.value.lyricsByTrackId[player.activeId.value] ?? null : detail.value.lyrics
})
const actions = computed({ get: () => detail.value.actions, set: value => { detail.value.actions = value } })
const { activeKeys: activeActionKeys, busyKeys, actionCount, bumpActionCount, initialize: initializeActions, refresh: refreshActions, handleAction } = useArticleActions({
  articleId: () => detail.value.id,
  actions,
  isAuthenticated,
  apiBase,
  initialStatus: () => ({ liked: detail.value.liked, collected: detail.value.collected }),
  onStatusChange: status => { detail.value.liked = status.liked; detail.value.collected = status.collected },
  title: () => detail.value.title,
  sharePayload: () => loaded.value ? {
    kind: 'MUSIC',
    title: detail.value.title,
    coverUrl: detail.value.coverUrl || null,
    authorName: detail.value.artist || detail.value.author.nickname,
    authorAvatarUrl: detail.value.author.avatarUrl,
    metaBadge: detail.value.album || (detail.value.audioSources.length > 1 ? t('music.detail.posterTrackCount', { count: detail.value.audioSources.length }) : null),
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
  submit: submitComment,
  loadMore: loadMoreComments,
  changeSort: handleCommentSortChange,
  toggleLike: handleCommentLike,
  removeComment: handleCommentDelete,
  editComment: handleCommentEdit,
  togglePin: handleCommentPin
} = useArticleComments({
    targetCommentId, commentsReady: () => loaded.value && !commentsPending.value,
  articleId: () => detail.value.id,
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
useSeo({ title: () => detail.value.title || t('seo.music.title'), description: () => (detail.value.summary.trim() || richTextToPlainText(detail.value.description)).slice(0,155) || t('seo.music.description'), image: () => detail.value.coverUrl || null, ogType: 'article' })
onMounted(() => {
  pageMounted.value = true
  void loadDeferred()
})
watch(loaded, value => {
  if (!value) return
  initializeActions()
  void refreshActions()
  if (pageMounted.value) void loadDeferred()
}, { immediate: true })
watch(isAuthenticated, () => { if (loaded.value) void refreshActions() })

const report = useReportDialog()
const contentDownload = useContentDownload()
</script>
<template>
  <div>
    <ContentDetailLayout
      :focus-mode="isRatingRestricted"
      :load-error="loaded ? undefined : error"
      :failure-message="t('music.detail.loadFailed')" :not-found-message="t('music.detail.notFound')"
      :retry="refreshInitialDetail" page-test-id="music-detail-page" sidebar-class="hidden lg:block">
      <template #actions>
        <ArticleActionRail
          :actions="detail.actions"
          :show-report="!isAuthorSelf"
          :active-keys="activeActionKeys"
          :busy-keys="busyKeys"
          :loading="showSkeleton"
          i18n-namespace="music.detail.actions"
          @action="p => p.key === 'report' ? report.open({ targetType: 'ARTICLE', targetId: id }) : p.key === 'download' ? contentDownload.open(detail.downloadGroups ?? []) : handleAction(p)"
        />
      </template>

        <ContentRatingGate v-if="isRatingRestricted" />
        <template v-else>
        <ContentDetailHeader
          v-if="hasTitle || showSkeleton"
          test-id-prefix="music-detail"
          :type="detail.type"
          :loading="!hasTitle"
          :title="detail.title"
          :published-at="detail.publishedAt"
          :views="detail.views"
          :likes="titleLikeCount"
        />
        <MusicPlayer
          v-if="showSkeleton || detail.audioSources.length > 0"
          :title="detail.title"
          :artist="detail.artist"
          :album="detail.album"
          :release-date="detail.releaseDate"
          :cover-url="detail.coverUrl"
          :tracks="detail.audioSources"
          :lyrics-source="activeLyrics"
          :player="pagePlayer"
          :loading="showSkeleton"
          expandable
          @expand="openFullPlayer"
        />
        <AuthorCompactBar
          v-if="showSkeleton || detail.author.id"
          class="lg:hidden"
          :author="detail.author"
          i18n-prefix="music.detail"
          :follow-busy="followBusy"
          :is-self="isAuthorSelf"
          :compose-disabled="composeDisabled"
          :loading="showSkeleton"
          @follow-toggle="handleFollowToggle"
          @direct-message="handleDirectMessage"
          @compose-article="handleComposeArticle"
          @view-user-center="handleViewUserCenter"
          @view-author="handleViewAuthor"
        />
        <ContentDescription
          test-id-prefix="music-detail"
          :html="detail.description"
          :loading="showSkeleton"
          :empty-text="t('music.detail.emptyDescription')"
        >
          <ContentTaxonomyList v-if="detail.taxonomy?.length" data-testid="music-detail-taxonomy" :terms="detail.taxonomy" section-path="/music" />
          <ContentTagList v-if="detail.tags.length" :tags="detail.tags" />
        </ContentDescription>
        <LoadErrorState v-if="commentsError" compact :pending="commentsPending" retry-test-id="comments-retry" @retry="retrySection('comments')" />
        <CommentPanel
          v-if="!commentsError"
          deletable
          editable
          :pinnable="isAuthorSelf"
          reportable
          mentionable
          multiline
          :comments="detail.comments"
          i18n-prefix="music.detail"
          :submitting="commentSubmitting"
          :has-more="commentHasMore"
          :loading-more="commentLoadingMore"
          :liking-ids="commentLikingIds" :expanding-ids="commentExpandingIds" :pinning-ids="commentPinningIds" :editing-ids="commentEditingIds" :total-count="commentTotalCount"
          :target-comment-id="targetCommentId"
          :loading="showSkeleton || commentsPending"
          :allow-creation="siteSettings.settings.value.content.allowComments"
          :sort="commentSort"
          :on-submit-comment="submitComment"
          @comment-expand-children="expandCommentChildren"
          @comment-like="handleCommentLike"
          @comment-delete="handleCommentDelete"
          @comment-edit="handleCommentEdit"
          @comment-pin="handleCommentPin"
          @load-more="loadMoreComments"
          @sort-change="handleCommentSortChange"
          @comment-report="({ commentId }) => report.open({ targetType: 'COMMENT', targetId: commentId })"
          @view-user="handleViewUser"
        />
        </template>
      <template v-if="!isRatingRestricted" #sidebar>
        <AuthorProfileCard
          v-if="showSkeleton || detail.author.id"
          :author="detail.author"
          i18n-prefix="music.detail"
          :follow-busy="followBusy"
          :is-self="isAuthorSelf"
          :compose-disabled="composeDisabled"
          :loading="showSkeleton"
          @follow-toggle="handleFollowToggle"
          @direct-message="handleDirectMessage"
          @compose-article="handleComposeArticle"
          @view-user-center="handleViewUserCenter"
          @view-author="handleViewAuthor"
        />
        <LoadErrorState v-if="recommendationsError" compact :pending="recommendationsPending" retry-test-id="recommendations-retry" @retry="retrySection('recommendations')" />
        <ContentRecommendationList
          v-if="detail.recommendations.length || showSkeleton || recommendationsPending"
          :items="detail.recommendations"
          :loading="showSkeleton || recommendationsPending"
        />
      </template>
    </ContentDetailLayout>
    <ReportDialog
      :open="report.isOpen.value"
      :submitting="report.submitting.value"
      @submit="report.submit"
      @close="report.close"
    />
    <ContentDownloadDialog
      :open="contentDownload.isOpen.value"
      :groups="contentDownload.groups.value"
      :downloading="contentDownload.downloading.value"
      @download="contentDownload.download"
      @close="contentDownload.close"
    />
  </div>
</template>
