<script setup lang="ts">
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
import EmptyState from '../../../components/ui/EmptyState.vue'
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useLiteratureDetail } from '../../../composables/content/useLiteratureDetail'
import { useContentDetailPage } from '../../../composables/content/useContentDetailPage'
import { richTextToPlainText } from '../../../features/content/presentation/richTextSanitizer'
import { mapContentArticleToLiteratureDetail } from '../../../features/content/presentation/literatureDetail'
import ContentDetailLayout from '../../../components/content/detail/ContentDetailLayout.vue'
import ContentRatingGate from '../../../components/content/detail/ContentRatingGate.vue'
import ContentDetailHeader from '../../../components/content/detail/ContentDetailHeader.vue'
import LiteratureReadingGuide from '../../../components/content/detail/LiteratureReadingGuide.vue'
import ContentTagList from '../../../components/content/detail/ContentTagList.vue'
import ContentTaxonomyList from '../../../components/content/detail/ContentTaxonomyList.vue'
import RichTextContent from '../../../components/shared/RichTextContent.vue'
import ArticleActionRail from '../../../components/content/common/ArticleActionRail.vue'
import AuthorCompactBar from '../../../components/content/detail/AuthorCompactBar.vue'
import AuthorProfileCard from '../../../components/content/detail/AuthorProfileCard.vue'
import ContentRecommendationList from '../../../components/content/detail/ContentRecommendationList.vue'
import { useReportDialog } from '../../../composables/moderation/useReportDialog'
import { useContentDownload } from '../../../composables/content/useContentDownload'

const { t } = useI18n()
/** 作品页只加载导读与目录，完整正文由现有章节页按需读取。 */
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
  asyncDataKeyPrefix: 'literature-detail',
  mapArticle: (article, currentLocale) => mapContentArticleToLiteratureDetail(article, currentLocale),
  useDetail: (articleId, detailOptions) => useLiteratureDetail(articleId, detailOptions),
  messages: {
    notFound: () => t('literature.detail.notFound')
  },
  authorI18nPrefix: 'literature.detail',
  sharePayload: (current, isLoaded) => isLoaded
    ? {
        kind: 'LITERATURE',
        title: current.title,
        coverUrl: current.coverUrl || null,
        authorName: current.author.nickname,
        authorAvatarUrl: current.author.avatarUrl,
        metaBadge: current.chapters.length > 1 ? t('literature.detail.posterChapterCount', { count: current.chapters.length }) : null,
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
    title: () => current.value.title || t('pages.literature.title'),
    description: () => richTextToPlainText(current.value.summary || current.value.bodyHtml).slice(0, 155) || t('pages.literature.description'),
    image: () => current.value.coverUrl || null,
    ogType: 'article'
  })
})

const hasIntro = computed(() => Boolean(richTextToPlainText(detail.value.bodyHtml).trim()) || /<(?:img\b|div\b[^>]*data-hide-locked)/i.test(detail.value.bodyHtml))
/** 导读正文里已有封面时不重复展示；章节里的插图留在阅读页。 */
const coverFailed = ref(false)
watch(() => detail.value.coverUrl, () => { coverFailed.value = false })
const showCover = computed(() => Boolean(detail.value.coverUrl)
  && !coverFailed.value)

const CommentPanel = defineAsyncComponent(() => import('../../../components/content/detail/CommentPanel.vue'))
const ReportDialog = defineAsyncComponent(() => import('../../../components/moderation/ReportDialog.vue'))
const ContentDownloadDialog = defineAsyncComponent(() => import('../../../components/content/detail/ContentDownloadDialog.vue'))

const report = useReportDialog()
const reportDialogMounted = ref(false)
watch(report.isOpen, (open) => {
  if (open) reportDialogMounted.value = true
}, { immediate: true })
const contentDownload = useContentDownload({ identity: id })
const downloadDialogMounted = ref(false)
watch(contentDownload.isOpen, (open) => {
  if (open) downloadDialogMounted.value = true
}, { immediate: true })
</script>

<template>
  <div>
    <ContentDetailLayout
      :focus-mode="isRatingRestricted"
      :load-error="loaded ? undefined : error"
      :failure-message="t('literature.detail.loadFailed')" :not-found-message="t('literature.detail.notFound')"
      :retry="refreshInitialDetail" page-test-id="literature-detail-page" main-test-id="literature-detail-main" sidebar-test-id="literature-detail-sidebar" sidebar-class="hidden lg:block"
    >
      <template #actions>
        <ArticleActionRail :actions="detail.actions" :show-report="!isAuthorSelf" :active-keys="activeKeys" :busy-keys="busyKeys" :loading="showSkeleton" i18n-namespace="literature.detail.actions" @action="p => p.key === 'report' ? report.open({ targetType: 'ARTICLE', targetId: id }) : p.key === 'download' ? contentDownload.open(detail.downloadGroups ?? []) : handleAction(p)" />
      </template>

      <ContentRatingGate v-if="isRatingRestricted" />

      <template v-else-if="loaded && !isRatingRestricted">
        <ContentDetailHeader
          test-id-prefix="literature-detail"
          :type="detail.type"
          :title="detail.title"
          :published-at="detail.publishedAt"
          :views="detail.views"
          :likes="actionCount('like') ?? detail.likes"
        />
        <LiteratureReadingGuide v-if="showCover || detail.chapters.length" :work="detail" :show-cover="showCover" @cover-error="coverFailed = true" />
        <AuthorCompactBar v-if="hasAuthor" :author="detail.author" i18n-prefix="literature.detail" :follow-busy="followBusy" :is-self="isAuthorSelf" :compose-disabled="composeDisabled" @follow-toggle="handleFollowToggle" @direct-message="handleDirectMessage" @compose-article="handleComposeArticle" @view-user-center="handleViewUserCenter" @view-author="handleViewAuthor" />
        <section v-if="hasIntro || detail.taxonomy?.length || detail.tags.length" id="literature-intro" data-testid="literature-intro" class="scroll-mt-24 space-y-5 rounded-[var(--md-sys-shape-extra-large)] bg-white p-5 dark:bg-slate-900">
          <RichTextContent v-if="hasIntro" :html="detail.bodyHtml" variant="reading" />
          <ContentTaxonomyList v-if="detail.taxonomy?.length" data-testid="literature-detail-taxonomy" :terms="detail.taxonomy" section-path="/literature" />
          <ContentTagList v-if="detail.tags.length" data-testid="literature-detail-tags" :tags="detail.tags" />
        </section>
        <section v-if="!detail.chapters.length" id="literature-toc" data-testid="literature-toc-section" class="min-w-0 scroll-mt-24 rounded-[var(--md-sys-shape-extra-large)] bg-white p-5 dark:bg-slate-900">
          <h2 class="mb-4 text-base font-semibold">
            {{ t('literature.detail.toc') }}
          </h2>
          <EmptyState compact icon="i-lucide-book-open" :message="t('literature.detail.noChapters')" />
        </section>
      </template>

      <div v-else-if="!isRatingRestricted" data-testid="literature-detail-skeleton" class="space-y-5" aria-hidden="true">
        <ContentDetailHeader loading test-id-prefix="literature-detail" :type="detail.type" />
        <LiteratureReadingGuide :work="detail" loading />
        <AuthorCompactBar :author="detail.author" i18n-prefix="literature.detail" loading />
        <div class="space-y-4 rounded-[var(--md-sys-shape-extra-large)] bg-white p-5 dark:bg-slate-900">
          <div class="ef-shimmer h-5 w-16 rounded" /><div class="ef-shimmer h-11 w-full rounded-lg" />
        </div>
      </div>

      <LoadErrorState v-if="commentsError" compact :pending="commentsPending" retry-test-id="comments-retry" @retry="retrySection('comments')" />
      <CommentPanel v-if="!isRatingRestricted && !commentsError" deletable editable :pinnable="isAuthorSelf" reportable mentionable multiline :comments="detail.comments" i18n-prefix="literature.detail" :total-count="commentTotalCount" :submitting="commentSubmitting" :has-more="commentHasMore" :loading-more="commentLoadingMore" :liking-ids="commentLikingIds" :expanding-ids="commentExpandingIds" :pinning-ids="commentPinningIds" :editing-ids="commentEditingIds" :target-comment-id="targetCommentId" :loading="showSkeleton || commentsPending" :allow-creation="siteSettings.settings.value.content.allowComments" :sort="commentSort" :on-submit-comment="submitComment" @comment-expand-children="expandCommentChildren" @comment-like="toggleCommentLike" @comment-delete="deleteComment" @comment-edit="handleCommentEdit" @comment-pin="handleCommentPin" @load-more="loadMoreComments" @sort-change="handleCommentSortChange" @view-user="handleViewUser" @comment-report="({ commentId }) => report.open({ targetType: 'COMMENT', targetId: commentId })" />

      <template v-if="!isRatingRestricted" #sidebar>
        <AuthorProfileCard v-if="hasAuthor || showSkeleton" :author="detail.author" i18n-prefix="literature.detail" :follow-busy="followBusy" :is-self="isAuthorSelf" :compose-disabled="composeDisabled" :loading="showSkeleton" @follow-toggle="handleFollowToggle" @direct-message="handleDirectMessage" @compose-article="handleComposeArticle" @view-user-center="handleViewUserCenter" @view-author="handleViewAuthor" />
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
      @download="contentDownload.download"
      @close="contentDownload.close"
    />
  </div>
</template>
