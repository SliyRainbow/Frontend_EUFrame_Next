<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { computed, onMounted, onServerPrefetch, ref, watch } from 'vue'
import { createError, useAsyncData, useI18n, useRequestFetch, useRoute, useRuntimeConfig } from '#imports'
import { useGameDetail } from '../../composables/content/useGameDetail'
import { useArticleActions } from '../../composables/content/useArticleActions'
import { useArticleComments } from '../../composables/content/useArticleComments'
import { useContentAuthorActions } from '../../composables/content/useContentAuthorActions'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useAuthDialog } from '../../composables/auth/useAuthDialog'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { useSeo } from '../../composables/ui/useSeo'
import { richTextToPlainText } from '../../features/content/presentation/richTextSanitizer'
import type { GameDetailView } from '../../features/content/model/gameDetail'
import { isArticleLoginRequired, isArticleNotFoundError, isArticleRatingRestrictedError, ratingRestrictedErrorPayload, type ArticleDetailFetcher, type FetchArticleDetailOptions } from '../../features/content/api/articleDetail'
import { fetchContentArticle } from '../../features/content/api/article'
import { mapContentArticleToGameDetail } from '../../features/content/presentation/gameDetail'
import {
  fetchArticleActionStatus,
  setArticleCollected,
  setArticleLike
} from '../../features/content/api/articleActions'
import ContentDetailLayout from '../../components/content/detail/ContentDetailLayout.vue'
import ContentRatingGate from '../../components/content/detail/ContentRatingGate.vue'
import { useViewHistoryRecording } from '../../composables/recommendation/useViewHistoryRecording'
import ContentDetailHeader from '../../components/content/detail/ContentDetailHeader.vue'
import GameDetailHero from '../../components/content/detail/GameDetailHero.vue'
import ContentTaxonomyList from '../../components/content/detail/ContentTaxonomyList.vue'
import ContentTagList from '../../components/content/detail/ContentTagList.vue'
import { summarizeGameInfo } from '../../features/content/presentation/gameInfo'
import RichTextContent from '../../components/shared/RichTextContent.vue'
import ArticleActionRail from '../../components/content/common/ArticleActionRail.vue'
import AuthorCompactBar from '../../components/content/detail/AuthorCompactBar.vue'
import AuthorProfileCard from '../../components/content/detail/AuthorProfileCard.vue'
import ContentRecommendationList from '../../components/content/detail/ContentRecommendationList.vue'
import CommentPanel from '../../components/content/detail/CommentPanel.vue'
import ReportDialog from '../../components/moderation/ReportDialog.vue'
import { useReportDialog } from '../../composables/moderation/useReportDialog'
import { useContentDownload } from '../../composables/content/useContentDownload'
import { useGameDownloadLinks } from '../../composables/content/useGameDownloadLinks'
import ContentDownloadDialog from '../../components/content/detail/ContentDownloadDialog.vue'

const { t, locale } = useI18n()
const route = useRoute()
const config = useRuntimeConfig()
const { isAuthenticated, sessionKey } = useAuthSession()
const { openAuthDialog } = useAuthDialog()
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

async function fetchPageBase(articleId: string, options: FetchArticleDetailOptions = {}): Promise<GameDetailView> {
  return mapContentArticleToGameDetail(await fetchContentArticle(articleId, {
    baseURL: options.apiBase,
    signal: options.signal,
    fetcher: options.fetcher
  }), locale.value)
}

const { data: initialDetail, error: initialError, refresh: refreshInitialDetail } = useAsyncData(
  computed(() => `game-detail:${id.value}:${sessionKey.value}`),
  async (_nuxtApp, context) => {
    try {
      return await fetchPageBase(id.value, { apiBase: apiBase.value, fetcher: requestFetch, signal: context.signal })
    } catch (error) {
      if (isArticleLoginRequired(error)) throw createError({ statusCode: 401, message: t('contentAccess.membersOnly') })
      if (isArticleNotFoundError(error)) throw createError({ statusCode: 404, message: t('game.detail.notFound') })
      if (isArticleRatingRestrictedError(error)) throw createError(ratingRestrictedErrorPayload(t('ratingGate.title')))
      throw error
    }
  },
  { dedupe: 'cancel' }
)

const commentCursor = ref<string | null>(null)
const commentHasMore = ref(true)
const { detail, loaded, commentsPending, recommendationsPending, commentsError, recommendationsError, retrySection, error: clientError, loadDeferred } = useGameDetail(id, {
  apiBase: apiBase.value,
  initialDetail,
  viewerKey: sessionKey,
  fetcher: fetchPageBase,
  commentPagination: { cursor: commentCursor, hasMore: commentHasMore },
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
const showSkeleton = computed(() => !loaded.value)
const hasAuthor = computed(() => Boolean(detail.value.author.id))
useViewHistoryRecording(() => loaded.value && !isRatingRestricted.value ? detail.value.id : null)
const pageMounted = ref(false)

const actions = computed({ get: () => detail.value.actions, set: value => { detail.value.actions = value } })
const { activeKeys, busyKeys, actionCount, bumpActionCount, initialize, refresh, handleAction } = useArticleActions({
  articleId: () => detail.value.id,
  actions,
  isAuthenticated,
  apiBase,
  initialStatus: () => ({ liked: detail.value.liked, collected: detail.value.collected }),
  onStatusChange: status => { detail.value.liked = status.liked; detail.value.collected = status.collected },
  title: () => detail.value.title,
  sharePayload: () => loaded.value ? {
    kind: 'GAME',
    title: detail.value.title,
    coverUrl: detail.value.coverUrl || detail.value.media.find(item => item.kind === 'image')?.url || null,
    authorName: detail.value.developer || detail.value.author.nickname,
    authorAvatarUrl: detail.value.author.avatarUrl,
    metaBadge: detail.value.releases[0]?.versionName || detail.value.engine || null,
    summary: detail.value.summary || richTextToPlainText(detail.value.bodyHtml),
    tags: detail.value.tags,
    publishedAt: detail.value.publishedAt
  } : null,
  services: { fetchStatus: fetchArticleActionStatus, setLike: setArticleLike, setCollect: setArticleCollected }
})

const comments = computed({ get: () => detail.value.comments, set: value => { detail.value.comments = value } })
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
    targetCommentId, commentsReady: () => loaded.value && !commentsPending.value,
  articleId: () => detail.value.id,
  comments,
  cursor: commentCursor,
  hasMore: commentHasMore,
  apiBase,
  isAuthenticated,
  allowCreation: () => siteSettings.settings.value.content.allowComments,
  count: () => detail.value.commentCount,
  onLoginRequired: () => { void openAuthDialog('login') },
  onCountChange: delta => { detail.value.commentCount += delta; bumpActionCount('comment', delta) },
  onSubmitSuccess: ({ pending }) => {
    feedback.success(t(pending ? 'feedback.actions.commentPendingReview' : 'feedback.actions.commentPosted'))
    if (!pending) void refreshInitialDetail()
  },
  onError: value => feedback.error(value instanceof Error ? value : t('feedback.actions.commentFailed')),
  onCommentsClosed: () => siteSettings.refresh()
})

const {
  followBusy, isAuthorSelf, composeDisabled, handleFollowToggle, handleDirectMessage, handleComposeArticle,
  handleViewUserCenter, handleViewAuthor, handleViewUser
} = useContentAuthorActions(detail, apiBase, 'game.detail')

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
const gameLinks = useGameDownloadLinks()
const gameInfo = computed(() => summarizeGameInfo(detail.value))
</script>

<template>
  <div>
    <ContentDetailLayout
      :focus-mode="isRatingRestricted"
      :load-error="loaded ? undefined : error"
      :failure-message="t('game.detail.loadFailed')" :not-found-message="t('game.detail.notFound')"
      :retry="refreshInitialDetail" page-test-id="game-detail-page" main-test-id="game-detail-main" sidebar-test-id="game-detail-sidebar" sidebar-class="hidden lg:block">
      <template #actions>
        <ArticleActionRail :actions="detail.actions" :show-report="!isAuthorSelf" :active-keys="activeKeys" :busy-keys="busyKeys" :loading="showSkeleton" i18n-namespace="game.detail.actions" @action="p => p.key === 'report' ? report.open({ targetType: 'ARTICLE', targetId: id }) : p.key === 'download' ? contentDownload.open(detail.downloadGroups ?? []) : handleAction(p)" />
      </template>

      <ContentRatingGate v-if="isRatingRestricted" />

      <template v-else-if="loaded && !isRatingRestricted">
        <ContentDetailHeader
          test-id-prefix="game-detail"
          :type="detail.type"
          :title="detail.title"
          :published-at="detail.publishedAt"
          :views="detail.views"
          :likes="actionCount('like') ?? detail.likes"
        />
        <GameDetailHero :url="detail.coverUrl" :media="detail.media" :title="detail.title" :info="gameInfo" />
        <AuthorCompactBar v-if="hasAuthor" :author="detail.author" i18n-prefix="game.detail" :follow-busy="followBusy" :is-self="isAuthorSelf" :compose-disabled="composeDisabled" @follow-toggle="handleFollowToggle" @direct-message="handleDirectMessage" @compose-article="handleComposeArticle" @view-user-center="handleViewUserCenter" @view-author="handleViewAuthor" />
        <!-- 与视频、音乐详情页同一种白色区块，分类与标签同样放在区块末尾；老站正文自带「介绍」之类的标题，这里的标题只给读屏 -->
        <article data-testid="game-description-surface" class="rounded-[var(--md-sys-shape-extra-large)] bg-white p-5 dark:bg-slate-900">
          <h2 class="sr-only">{{ t('game.detail.descriptionTitle') }}</h2>
          <RichTextContent :html="detail.bodyHtml" variant="reading">
            <template #empty>{{ t('game.detail.emptyBody') }}</template>
          </RichTextContent>
          <ContentTaxonomyList v-if="detail.taxonomy?.length" data-testid="game-detail-taxonomy" class="mt-5" :terms="detail.taxonomy" section-path="/games" />
          <ContentTagList v-if="detail.tags.length" data-testid="game-detail-tags" class="mt-5" :tags="detail.tags" />
        </article>
      </template>

      <div v-else-if="!isRatingRestricted" data-testid="game-detail-skeleton" class="space-y-5" aria-hidden="true">
        <ContentDetailHeader loading test-id-prefix="game-detail" :type="detail.type" />
        <GameDetailHero loading :title="detail.title" />
        <AuthorCompactBar :author="detail.author" i18n-prefix="game.detail" loading />
        <div class="space-y-3 rounded-[var(--md-sys-shape-extra-large)] bg-white p-5 dark:bg-slate-900"><div v-for="line in 8" :key="line" class="h-4 animate-pulse rounded bg-slate-200 dark:bg-slate-800" :class="line % 3 === 0 ? 'w-4/5' : 'w-full'" /></div>
      </div>

      <LoadErrorState v-if="commentsError" compact :pending="commentsPending" retry-test-id="comments-retry" @retry="retrySection('comments')" />
      <CommentPanel v-if="!isRatingRestricted && !commentsError" deletable editable :pinnable="isAuthorSelf" reportable mentionable multiline :comments="detail.comments" i18n-prefix="game.detail" :total-count="commentTotalCount" :submitting="commentSubmitting" :has-more="commentHasMore" :loading-more="commentLoadingMore" :liking-ids="commentLikingIds" :expanding-ids="commentExpandingIds" :pinning-ids="commentPinningIds" :editing-ids="commentEditingIds" :target-comment-id="targetCommentId" :loading="showSkeleton || commentsPending" :allow-creation="siteSettings.settings.value.content.allowComments" :sort="commentSort" :on-submit-comment="submitComment" @comment-expand-children="expandCommentChildren" @comment-like="toggleCommentLike" @comment-delete="deleteComment" @comment-edit="handleCommentEdit" @comment-pin="handleCommentPin" @load-more="loadMoreComments" @sort-change="handleCommentSortChange" @view-user="handleViewUser" @comment-report="({ commentId }) => report.open({ targetType: 'COMMENT', targetId: commentId })" />

      <template v-if="!isRatingRestricted" #sidebar>
        <AuthorProfileCard v-if="hasAuthor || showSkeleton" :author="detail.author" i18n-prefix="game.detail" :follow-busy="followBusy" :is-self="isAuthorSelf" :compose-disabled="composeDisabled" :loading="showSkeleton" @follow-toggle="handleFollowToggle" @direct-message="handleDirectMessage" @compose-article="handleComposeArticle" @view-user-center="handleViewUserCenter" @view-author="handleViewAuthor" />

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
      :revealed="gameLinks.revealed.value"
      :pending-link-id="gameLinks.pendingId.value"
      @download="contentDownload.download"
      @reveal-link="gameLinks.reveal"
      @copy-code="gameLinks.copyCode"
      @close="contentDownload.close"
    />
  </div>
</template>
