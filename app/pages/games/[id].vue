<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useGameDetail } from '../../composables/content/useGameDetail'
import { useContentDetailPage } from '../../composables/content/useContentDetailPage'
import { richTextToPlainText } from '../../features/content/presentation/richTextSanitizer'
import { mapContentArticleToGameDetail } from '../../features/content/presentation/gameDetail'
import ContentDetailLayout from '../../components/content/detail/ContentDetailLayout.vue'
import ContentRatingGate from '../../components/content/detail/ContentRatingGate.vue'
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
import { useReportDialog } from '../../composables/moderation/useReportDialog'
import { useContentDownload } from '../../composables/content/useContentDownload'
import { useGameDownloadLinks } from '../../composables/content/useGameDownloadLinks'

const { t } = useI18n()
const {
  id,
  siteSettings,
  detail,
  loaded,
  error,
  refreshInitialDetail,
  isRatingRestricted,
  showSkeleton,
  hasAuthor,
  commentsPending,
  recommendationsPending,
  commentsError,
  recommendationsError,
  retrySection,
  commentHasMore,
  targetCommentId,
  activeKeys,
  busyKeys,
  actionCount,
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
} = useContentDetailPage({
  asyncDataKeyPrefix: 'game-detail',
  mapArticle: (article, currentLocale) => mapContentArticleToGameDetail(article, currentLocale),
  useDetail: (articleId, detailOptions) => useGameDetail(articleId, detailOptions),
  messages: {
    notFound: () => t('game.detail.notFound')
  },
  authorI18nPrefix: 'game.detail',
  sharePayload: (current, isLoaded) => isLoaded
    ? {
        kind: 'GAME',
        title: current.title,
        coverUrl: current.coverUrl || current.media.find(item => item.kind === 'image')?.url || null,
        authorName: current.developer || current.author.nickname,
        authorAvatarUrl: current.author.avatarUrl,
        metaBadge: current.releases[0]?.versionName || current.engine || null,
        summary: current.summary || richTextToPlainText(current.bodyHtml),
        tags: current.tags,
        publishedAt: current.publishedAt
      }
    : null,
  commentCount: {
    get: current => current.commentCount,
    update: (current, delta) => { current.commentCount += delta }
  },
  seo: current => ({
    title: () => current.value.title || t('pages.games.title'),
    description: () => richTextToPlainText(current.value.summary || current.value.bodyHtml).slice(0, 155) || t('pages.games.description'),
    image: () => current.value.coverUrl || null,
    ogType: 'article'
  })
})

const CommentPanel = defineAsyncComponent(() => import('../../components/content/detail/CommentPanel.vue'))
const ReportDialog = defineAsyncComponent(() => import('../../components/moderation/ReportDialog.vue'))
const ContentDownloadDialog = defineAsyncComponent(() => import('../../components/content/detail/ContentDownloadDialog.vue'))

const report = useReportDialog()
const reportDialogMounted = ref(false)
watch(report.isOpen, (open) => {
  if (open) reportDialogMounted.value = true
}, { immediate: true })
const contentDownload = useContentDownload()
const downloadDialogMounted = ref(false)
watch(contentDownload.isOpen, (open) => {
  if (open) downloadDialogMounted.value = true
}, { immediate: true })
const gameLinks = useGameDownloadLinks()
const gameInfo = computed(() => summarizeGameInfo(detail.value))
</script>

<template>
  <div>
    <ContentDetailLayout
      :focus-mode="isRatingRestricted"
      :load-error="loaded ? undefined : error"
      :failure-message="t('game.detail.loadFailed')" :not-found-message="t('game.detail.notFound')"
      :retry="refreshInitialDetail" page-test-id="game-detail-page" main-test-id="game-detail-main" sidebar-test-id="game-detail-sidebar" sidebar-class="hidden lg:block"
    >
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
          <h2 class="sr-only">
            {{ t('game.detail.descriptionTitle') }}
          </h2>
          <RichTextContent :html="detail.bodyHtml" variant="reading">
            <template #empty>
              {{ t('game.detail.emptyBody') }}
            </template>
          </RichTextContent>
          <ContentTaxonomyList v-if="detail.taxonomy?.length" data-testid="game-detail-taxonomy" class="mt-5" :terms="detail.taxonomy" section-path="/games" />
          <ContentTagList v-if="detail.tags.length" data-testid="game-detail-tags" class="mt-5" :tags="detail.tags" />
        </article>
      </template>

      <div v-else-if="!isRatingRestricted" data-testid="game-detail-skeleton" class="space-y-5" aria-hidden="true">
        <ContentDetailHeader loading test-id-prefix="game-detail" :type="detail.type" />
        <GameDetailHero loading :title="detail.title" />
        <AuthorCompactBar :author="detail.author" i18n-prefix="game.detail" loading />
        <div class="space-y-3 rounded-[var(--md-sys-shape-extra-large)] bg-white p-5 dark:bg-slate-900">
          <div v-for="line in 8" :key="line" class="h-4 animate-pulse rounded bg-slate-200 dark:bg-slate-800" :class="line % 3 === 0 ? 'w-4/5' : 'w-full'" />
        </div>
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
      v-if="reportDialogMounted"
      :open="report.isOpen.value"
      :submitting="report.submitting.value"
      @submit="report.submit"
      @close="report.close"
    />
    <ContentDownloadDialog
      v-if="downloadDialogMounted"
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
