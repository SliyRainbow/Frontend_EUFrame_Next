<script setup lang="ts">
import { computed, onMounted, onServerPrefetch, ref, watch } from 'vue'
import { createError, useAsyncData, useI18n, useRequestFetch, useRoute, useRuntimeConfig } from '#imports'
import { useGameDetail } from '../../composables/content/useGameDetail'
import { useArticleActions } from '../../composables/content/useArticleActions'
import { useArticleComments } from '../../composables/content/useArticleComments'
import { useContentAuthorActions } from '../../composables/content/useContentAuthorActions'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useAuthNavigation } from '../../composables/auth/useAuthNavigation'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { useSeo } from '../../composables/ui/useSeo'
import { richTextToPlainText } from '../../features/content/presentation/rich-text-sanitizer'
import type { GameDetailDTO } from '../../features/content/model/game-detail'
import { isArticleNotFoundError, isArticleRatingRestrictedError, ratingRestrictedErrorPayload, type ArticleDetailFetcher, type FetchArticleDetailOptions } from '../../features/content/api/article-detail'
import { fetchContentArticle } from '../../features/content/api/content-article'
import { mapContentArticleToGameDetail } from '../../features/content/presentation/content-game-detail'
import {
  fetchArticleActionStatus,
  fetchArticleComments,
  setArticleCollected,
  setArticleLike
} from '../../features/content/api/article-actions'
import ContentDetailLayout from '../../components/content/detail/ContentDetailLayout.vue'
import ContentRatingGate from '../../components/content/detail/ContentRatingGate.vue'
import GameDetailHero from '../../components/content/detail/GameDetailHero.vue'
import ArticleRichText from '../../components/content/detail/ArticleRichText.vue'
import ArticleActionRail from '../../components/content/common/ArticleActionRail.vue'
import AuthorCompactBar from '../../components/content/detail/AuthorCompactBar.vue'
import AuthorProfileCard from '../../components/content/detail/AuthorProfileCard.vue'
import CommentPanel from '../../components/content/detail/CommentPanel.vue'
import ReportDialog from '../../components/common/ReportDialog.vue'
import { useReportDialog } from '../../composables/moderation/useReportDialog'
import { useContentDownload } from '../../composables/content/useContentDownload'
import ContentDownloadDialog from '../../components/content/detail/ContentDownloadDialog.vue'

const { t } = useI18n()
const route = useRoute()
const config = useRuntimeConfig()
const { isAuthenticated } = useAuthSession()
const { goToAuthPage } = useAuthNavigation()
const feedback = useFeedback()
const siteSettings = useSiteSettings()
const apiBase = computed(() => config.public.apiBase as string | undefined)
const id = computed(() => String(Array.isArray(route.params.id) ? route.params.id[0] : route.params.id ?? ''))
const targetCommentId = computed(() => {
  const raw = (route.query as Record<string, string | string[] | undefined>).comment
  const value = Array.isArray(raw) ? raw[0] : raw
  return value && /^[0-9]+$/.test(value) ? value : ''
})
const requestFetch = import.meta.server ? useRequestFetch() as ArticleDetailFetcher : undefined

async function fetchPageBase(articleId: string, options: FetchArticleDetailOptions = {}): Promise<GameDetailDTO> {
  return mapContentArticleToGameDetail(await fetchContentArticle(articleId, {
    baseURL: options.apiBase,
    signal: options.signal,
    fetcher: options.fetcher as never
  }))
}

const { data: initialDetail, error: initialError, refresh: refreshInitialDetail } = useAsyncData(
  computed(() => `game-detail:${id.value}`),
  async (_nuxtApp, context) => {
    try {
      return await fetchPageBase(id.value, { apiBase: apiBase.value, fetcher: requestFetch, signal: context.signal })
    } catch (error) {
      if (isArticleNotFoundError(error)) throw createError({ statusCode: 404, message: t('game.detail.notFound') })
      if (isArticleRatingRestrictedError(error)) throw createError(ratingRestrictedErrorPayload(t('ratingGate.title')))
      throw error
    }
  },
  { dedupe: 'cancel' }
)

const commentCursor = ref<string | null>(null)
const commentHasMore = ref(true)
const commentsFetcher = async (articleId: string, options: FetchArticleDetailOptions = {}) => {
  const page = await fetchArticleComments(articleId, { apiBase: options.apiBase, signal: options.signal })
  commentCursor.value = page.nextCursor
  commentHasMore.value = page.hasMore
  return page.items
}
const { detail, loaded, commentsPending, error: clientError, load, loadDeferred } = useGameDetail(id, {
  apiBase: apiBase.value,
  initialDetail,
  fetcher: fetchPageBase,
  commentsFetcher,
  autoLoadOnIdChange: false
})

if (import.meta.server) {
  onServerPrefetch(async () => {
    if (!initialDetail.value && !initialError.value) await refreshInitialDetail()
    if (isArticleNotFoundError(initialError.value)) throw createError({ statusCode: 404, message: t('game.detail.notFound') })
  })
}

const error = computed(() => clientError.value ?? initialError.value)
const isRatingRestricted = computed(() => isArticleRatingRestrictedError(error.value))
const showSkeleton = computed(() => !loaded.value && !error.value)
const hasAuthor = computed(() => Boolean(detail.value.author.id))
const errorMessage = computed(() => error.value instanceof Error ? error.value.message : t('game.detail.loadFailed'))
const pageMounted = ref(false)

const actions = computed({ get: () => detail.value.actions, set: value => { detail.value.actions = value } })
const { activeKeys, busyKeys, bumpActionCount, initialize, refresh, handleAction } = useArticleActions({
  articleId: () => detail.value.id,
  actions,
  isAuthenticated,
  apiBase,
  initialStatus: () => ({ liked: detail.value.liked, collected: detail.value.collected }),
  onStatusChange: status => { detail.value.liked = status.liked; detail.value.collected = status.collected },
  title: () => detail.value.title,
  services: { fetchStatus: fetchArticleActionStatus, setLike: setArticleLike, setCollect: setArticleCollected }
})

const comments = computed({ get: () => detail.value.comments, set: value => { detail.value.comments = value } })
const {
  submitting: commentSubmitting,
  loadingMore: commentLoadingMore,
  likingIds: commentLikingIds,
  totalCount: commentTotalCount,
  sort: commentSort,
  submit: submitComment,
  loadMore: loadMoreComments,
  changeSort: handleCommentSortChange,
  toggleLike: toggleCommentLike
} = useArticleComments({
  articleId: () => detail.value.id,
  comments,
  cursor: commentCursor,
  hasMore: commentHasMore,
  apiBase,
  isAuthenticated,
  allowCreation: () => siteSettings.settings.value.content.allowComments,
  count: () => detail.value.commentCount,
  onLoginRequired: () => { void goToAuthPage('login') },
  onCountChange: delta => { detail.value.commentCount += delta; bumpActionCount('comment', delta) },
  onSubmitSuccess: () => feedback.success(t('feedback.actions.commentPosted')),
  onError: value => feedback.error(value instanceof Error ? value : t('feedback.actions.commentFailed')),
  onCommentsClosed: () => siteSettings.refresh()
})

const {
  followBusy, isAuthorSelf, handleFollowToggle, handleDirectMessage, handleComposeArticle,
  handleViewUserCenter, handleViewAuthor, handleViewUser
} = useContentAuthorActions(detail, apiBase, 'game.detail')

async function retryDetail() {
  if (initialError.value) await refreshInitialDetail()
  else await load()
  if (loaded.value) await loadDeferred()
}

useSeo({
  title: () => detail.value.title || t('pages.games.title'),
  description: () => richTextToPlainText(detail.value.summary || detail.value.bodyHtml).slice(0, 155) || t('pages.games.description'),
  image: () => detail.value.coverUrl || null,
  ogType: 'article'
})

onMounted(() => { pageMounted.value = true; void loadDeferred() })
watch(loaded, (value) => {
  if (!value) return
  initialize()
  void refresh()
  if (pageMounted.value) void loadDeferred()
}, { immediate: true })
watch(isAuthenticated, () => { if (loaded.value) void refresh() })

const report = useReportDialog()
const contentDownload = useContentDownload()
</script>

<template>
  <div>
    <ContentDetailLayout
      :focus-mode="isRatingRestricted" page-test-id="game-detail-page" main-test-id="game-detail-main" sidebar-test-id="game-detail-sidebar" sidebar-class="hidden lg:block">
      <template #actions>
        <ArticleActionRail :actions="detail.actions" :show-report="!isAuthorSelf" :active-keys="activeKeys" :busy-keys="busyKeys" :loading="showSkeleton" i18n-namespace="game.detail.actions" @action="p => p.key === 'report' ? report.open({ targetType: 'ARTICLE', targetId: id }) : p.key === 'download' ? contentDownload.open(detail.downloadGroups ?? []) : handleAction(p)" />
      </template>

      <ContentRatingGate v-if="isRatingRestricted" />
      <div v-if="error && !isRatingRestricted" data-testid="game-detail-error" role="alert" class="rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-error-container)] p-5 text-[var(--md-sys-color-on-error-container)]">
        <p class="font-semibold">{{ errorMessage }}</p>
        <md-filled-tonal-button class="mt-3" @click="retryDetail">{{ t('game.detail.retry') }}</md-filled-tonal-button>
      </div>

      <template v-else-if="loaded && !isRatingRestricted">
        <GameDetailHero :detail="detail" />
        <AuthorCompactBar v-if="hasAuthor" :author="detail.author" i18n-prefix="game.detail" :follow-busy="followBusy" :is-self="isAuthorSelf" @follow-toggle="handleFollowToggle" @direct-message="handleDirectMessage" @compose-article="handleComposeArticle" @view-user-center="handleViewUserCenter" @view-author="handleViewAuthor" />
        <article data-testid="game-description-surface" class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface)] px-5 py-7 sm:px-9 sm:py-10 xl:px-12">
          <h2 class="mb-6 text-xl font-semibold text-[var(--md-sys-color-on-surface)]">{{ t('game.detail.descriptionTitle') }}</h2>
          <ArticleRichText :html="detail.bodyHtml" variant="reading">
            <template #empty>{{ t('game.detail.emptyBody') }}</template>
          </ArticleRichText>
        </article>
      </template>

      <div v-else-if="!isRatingRestricted" data-testid="game-detail-skeleton" class="space-y-5" aria-hidden="true">
        <div class="overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)]"><div class="ef-shimmer aspect-video w-full" /><div class="space-y-4 p-7"><div class="ef-shimmer h-5 w-24 rounded-lg" /><div class="ef-shimmer h-9 w-4/5 rounded-lg" /><div class="ef-shimmer h-20 w-full rounded-lg" /></div></div>
        <div class="space-y-3 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface)] p-10"><div v-for="line in 8" :key="line" class="ef-shimmer h-4 rounded-lg" :class="line % 3 === 0 ? 'w-4/5' : 'w-full'" /></div>
      </div>

      <CommentPanel v-if="!error && !isRatingRestricted" reportable mentionable multiline :comments="detail.comments" i18n-prefix="game.detail" :total-count="commentTotalCount" :submitting="commentSubmitting" :has-more="commentHasMore" :loading-more="commentLoadingMore" :liking-ids="commentLikingIds" :target-comment-id="targetCommentId" :loading="showSkeleton || commentsPending" :allow-creation="siteSettings.settings.value.content.allowComments" :sort="commentSort" @comment-submit="submitComment" @comment-like="toggleCommentLike" @load-more="loadMoreComments" @sort-change="handleCommentSortChange" @view-user="handleViewUser" @comment-report="({ commentId }) => report.open({ targetType: 'COMMENT', targetId: commentId })" />

      <template v-if="!isRatingRestricted" #sidebar>
        <AuthorProfileCard v-if="hasAuthor || showSkeleton" :author="detail.author" i18n-prefix="game.detail" :follow-busy="followBusy" :is-self="isAuthorSelf" :loading="showSkeleton" @follow-toggle="handleFollowToggle" @direct-message="handleDirectMessage" @compose-article="handleComposeArticle" @view-user-center="handleViewUserCenter" @view-author="handleViewAuthor" />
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
