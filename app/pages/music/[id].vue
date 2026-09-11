<script setup lang="ts">
import { computed, onMounted, onServerPrefetch, ref, watch } from 'vue'
import { createError, useAsyncData, useI18n, useRequestFetch, useRoute, useRuntimeConfig } from '#imports'
import { useMusicDetail } from '../../composables/content/useMusicDetail'
import { useMusicPlayer } from '../../composables/music/useMusicPlayer'
import type { AudioPlayerController } from '../../composables/content/useAudioPlayer'
import { useArticleActions } from '../../composables/content/useArticleActions'
import { useArticleComments } from '../../composables/content/useArticleComments'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useAuthNavigation } from '../../composables/auth/useAuthNavigation'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { useContentAuthorActions } from '../../composables/content/useContentAuthorActions'
import { useSeo } from '../../composables/ui/useSeo'
import { richTextToPlainText } from '../../features/content/presentation/rich-text-sanitizer'
import type { MusicDetailDTO } from '../../features/content/model/music-detail'
import { isArticleNotFoundError, isArticleRatingRestrictedError, ratingRestrictedErrorPayload, type FetchArticleDetailOptions, type ArticleDetailFetcher } from '../../features/content/api/article-detail'
import { fetchContentArticle } from '../../features/content/api/content-article'
import {
  fetchArticleActionStatus,
  fetchArticleComments,
  setArticleCollected,
  setArticleLike
} from '../../features/content/api/article-actions'
import { mapContentArticleToMusicDetail } from '../../features/content/presentation/content-music-detail'
import MusicDetailMediaStage from '../../components/content/detail/MusicDetailMediaStage.vue'
import AuthorCompactBar from '../../components/content/detail/AuthorCompactBar.vue'
import AuthorProfileCard from '../../components/content/detail/AuthorProfileCard.vue'
import CommentPanel from '../../components/content/detail/CommentPanel.vue'
import ReportDialog from '../../components/common/ReportDialog.vue'
import { useReportDialog } from '../../composables/moderation/useReportDialog'
import { useContentDownload } from '../../composables/content/useContentDownload'
import ContentDownloadDialog from '../../components/content/detail/ContentDownloadDialog.vue'
import ContentRecommendationList from '../../components/content/detail/ContentRecommendationList.vue'
import ArticleRichText from '../../components/content/detail/ArticleRichText.vue'
import ArticleActionRail from '../../components/content/common/ArticleActionRail.vue'
import ContentDetailLayout from '../../components/content/detail/ContentDetailLayout.vue'
import ContentRatingGate from '../../components/content/detail/ContentRatingGate.vue'

const { t, locale } = useI18n(), route = useRoute(), config = useRuntimeConfig()
function categoryLabel(term: { termNameZh: string; termNameEn: string }): string {
  return locale.value.startsWith('zh') ? term.termNameZh : (term.termNameEn || term.termNameZh)
}
const { isAuthenticated } = useAuthSession()
const { goToAuthPage } = useAuthNavigation()
const feedback = useFeedback()
const siteSettings = useSiteSettings()
const apiBase = computed(() => config.public.apiBase as string | undefined)
const id = computed(() => String(Array.isArray(route.params.id) ? route.params.id[0] : route.params.id ?? ''))
const commentCursor = ref<string | null>(null)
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
    fetcher: options.fetcher as never
  }))
}
const asyncDataKey = computed(() => `music-detail:${id.value}`)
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
      if (isArticleNotFoundError(err)) throw createError({ statusCode: 404, message: '音乐资源不存在' })
      if (isArticleRatingRestrictedError(err)) throw createError(ratingRestrictedErrorPayload('music.detail.ratingRestricted'))
      throw err
    }
  },
  { dedupe: 'cancel' }
)
const { detail, loaded, commentsPending, recommendationsPending, error: clientError, load, loadDeferred } = useMusicDetail(id, {
  apiBase: apiBase.value,
  initialDetail,
  fetcher: fetchPageBase,
  commentsFetcher: async (articleId, options = {}) => {
    const page = await fetchArticleComments(articleId, {
      apiBase: options.apiBase,
      signal: options.signal
    })
    commentCursor.value = page.nextCursor
    commentHasMore.value = page.hasMore
    return page.items
  },
  autoLoadOnIdChange: false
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
} = useContentAuthorActions(detail, apiBase, 'music.detail')
if (import.meta.server) {
  onServerPrefetch(async () => {
    if (!initialDetail.value && !initialError.value) await refreshInitialDetail()
    if (isArticleNotFoundError(initialError.value)) {
      throw createError({ statusCode: 404, message: '音乐资源不存在' })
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
// 全局播放器：离开本页继续播放（迷你条常驻）。进入/刷新详情页时把当前
// 作品的队列预装载进全局队列，面板上的播放按钮直接接管全局播放。
const musicRuntime = useMusicPlayer()
const player = musicRuntime.player

function ensurePageQueue() {
  if (!loaded.value || !detail.value.audioSources.length) return
  musicRuntime.ensureQueue(detail.value)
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

const showSkeleton = computed(() => !loaded.value && !error.value)
const hasTitle = computed(() => detail.value.title.trim().length > 0)
const errorMessage = computed(() => error.value instanceof Error ? error.value.message : t('music.detail.loadFailed'))
const activeLyrics = computed(() => detail.value.lyricsByTrackId[player.activeId.value] ?? detail.value.lyrics)
const commentHasMore = ref(true)
const actions = computed({ get: () => detail.value.actions, set: value => { detail.value.actions = value } })
const { activeKeys: activeActionKeys, busyKeys, actionCount, bumpActionCount, initialize: initializeActions, refresh: refreshActions, handleAction } = useArticleActions({
  articleId: () => detail.value.id,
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
  submit: submitComment,
  loadMore: loadMoreComments,
  changeSort: handleCommentSortChange,
  toggleLike: handleCommentLike
} = useArticleComments({
  articleId: () => detail.value.id,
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
useSeo({ title: () => detail.value.title || t('seo.music.title'), description: () => richTextToPlainText(detail.value.description).slice(0,155) || t('seo.music.description'), image: () => detail.value.coverUrl || null, ogType: 'article' })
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
      :focus-mode="isRatingRestricted" page-test-id="music-detail-page" sidebar-class="hidden lg:block">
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
      <div v-if="error" data-testid="music-detail-error" role="alert" class="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-700 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200"><p class="font-semibold">{{ errorMessage }}</p><button type="button" class="mt-3 rounded-lg bg-red-600 px-4 py-2 text-sm text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500" @click="retryDetail">{{ t('music.detail.retry') }}</button></div>
        <header v-else-if="hasTitle" class="space-y-3">
          <h1 data-testid="music-detail-title" class="line-clamp-2 text-[1.75rem] font-extrabold leading-tight text-slate-950 dark:text-slate-100">{{ detail.title }}</h1>
          <div class="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span class="rounded bg-blue-50 px-2.5 py-1 text-[0.6875rem] font-bold text-blue-600 dark:bg-blue-950/50 dark:text-blue-300">MUSIC</span>
            <span v-if="detail.publishedAt">{{ detail.publishedAt }}</span>
            <span v-if="detail.views" class="inline-flex items-center gap-1"><UIcon name="i-lucide-eye" class="size-4" />{{ detail.views }}</span>
            <span v-if="titleLikeCount" class="inline-flex items-center gap-1"><UIcon name="i-lucide-thumbs-up" class="size-4" />{{ titleLikeCount }}</span>
          </div>
        </header>
        <header v-else-if="showSkeleton" data-testid="music-detail-title-skeleton" class="space-y-3" aria-hidden="true">
          <div class="h-7 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          <div class="flex gap-2"><div class="h-4 w-12 animate-pulse rounded bg-slate-200 dark:bg-slate-800" /><div class="h-4 w-20 animate-pulse rounded bg-slate-200 dark:bg-slate-800" /><div class="h-4 w-16 animate-pulse rounded bg-slate-200 dark:bg-slate-800" /></div>
        </header>
        <MusicDetailMediaStage :article-id="detail.id" :title="detail.title" :artist="detail.artist" :album="detail.album" :cover-url="detail.coverUrl" :audio-sources="detail.audioSources" :lyrics-source="activeLyrics" :player="pagePlayer" :loading="showSkeleton" />
        <AuthorCompactBar
          v-if="showSkeleton || detail.author.id"
          class="lg:hidden"
          :author="detail.author"
          i18n-prefix="music.detail"
          :follow-busy="followBusy"
          :is-self="isAuthorSelf"
          :loading="showSkeleton"
          @follow-toggle="handleFollowToggle"
          @direct-message="handleDirectMessage"
          @compose-article="handleComposeArticle"
          @view-user-center="handleViewUserCenter"
          @view-author="handleViewAuthor"
        />
        <section class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
          <div v-if="showSkeleton" data-testid="music-detail-description-skeleton" class="space-y-2.5" aria-hidden="true"><div class="h-4 w-full animate-pulse rounded bg-slate-200 dark:bg-slate-800" /><div class="h-4 w-11/12 animate-pulse rounded bg-slate-200 dark:bg-slate-800" /><div class="h-4 w-3/4 animate-pulse rounded bg-slate-200 dark:bg-slate-800" /></div>
          <template v-else><ArticleRichText v-if="detail.description" :html="detail.description" /><p v-else class="text-slate-400 dark:text-slate-500">{{ t('music.detail.emptyDescription') }}</p><div v-if="detail.taxonomy?.length" class="mt-5 flex flex-wrap gap-2" data-testid="music-detail-taxonomy"><NuxtLink v-for="term in detail.taxonomy" :key="term.termId" :to="{ path: '/music/explore/latest', query: { category: term.termKey } }" class="rounded-full bg-[var(--md-sys-color-secondary-container)] px-3 py-1 text-sm font-medium text-[var(--md-sys-color-on-secondary-container)] transition hover:opacity-90">{{ categoryLabel(term) }}</NuxtLink></div><div v-if="detail.tags.length" class="mt-5 flex flex-wrap gap-2"><span v-for="tag in detail.tags" :key="tag" class="rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-300">{{ tag }}</span></div></template>
        </section>
        <ContentRecommendationList class="lg:hidden" :items="detail.recommendations" layout="horizontal" :loading="showSkeleton || recommendationsPending" />
        <CommentPanel
          reportable
          mentionable
          multiline
          :comments="detail.comments"
          i18n-prefix="music.detail"
          :submitting="commentSubmitting"
          :has-more="commentHasMore"
          :loading-more="commentLoadingMore"
          :liking-ids="commentLikingIds"
          :total-count="commentTotalCount"
          :target-comment-id="targetCommentId"
          :loading="showSkeleton || commentsPending"
          :allow-creation="siteSettings.settings.value.content.allowComments"
          :sort="commentSort"
          @comment-submit="submitComment"
          @comment-like="handleCommentLike"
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
          :loading="showSkeleton"
          @follow-toggle="handleFollowToggle"
          @direct-message="handleDirectMessage"
          @compose-article="handleComposeArticle"
          @view-user-center="handleViewUserCenter"
          @view-author="handleViewAuthor"
        />
        <ContentRecommendationList :items="detail.recommendations" :loading="showSkeleton || recommendationsPending" />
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
