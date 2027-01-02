<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import { defineAsyncComponent, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useGalleryDetail } from '../../composables/content/useGalleryDetail'
import { useContentDetailPage } from '../../composables/content/useContentDetailPage'
import { richTextToPlainText } from '../../features/content/presentation/richTextSanitizer'
import { mapContentArticleToGalleryDetail } from '../../features/content/presentation/galleryDetail'
import ContentDetailLayout from '../../components/content/detail/ContentDetailLayout.vue'
import ContentRatingGate from '../../components/content/detail/ContentRatingGate.vue'
import ContentDetailHeader from '../../components/content/detail/ContentDetailHeader.vue'
import ContentTagList from '../../components/content/detail/ContentTagList.vue'
import ContentTaxonomyList from '../../components/content/detail/ContentTaxonomyList.vue'
import GalleryImageCollection from '../../components/content/detail/GalleryImageCollection.vue'
import RichTextContent from '../../components/shared/RichTextContent.vue'
import ArticleActionRail from '../../components/content/common/ArticleActionRail.vue'
import AuthorCompactBar from '../../components/content/detail/AuthorCompactBar.vue'
import AuthorProfileCard from '../../components/content/detail/AuthorProfileCard.vue'
import ContentRecommendationList from '../../components/content/detail/ContentRecommendationList.vue'
import { useReportDialog } from '../../composables/moderation/useReportDialog'
import { useContentDownload } from '../../composables/content/useContentDownload'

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
  asyncDataKeyPrefix: 'gallery-detail',
  mapArticle: (article, currentLocale) => mapContentArticleToGalleryDetail(article, currentLocale),
  useDetail: (articleId, detailOptions) => useGalleryDetail(articleId, detailOptions),
  messages: {
    notFound: () => t('gallery.detail.notFound')
  },
  authorI18nPrefix: 'gallery.detail',
  sharePayload: (current, isLoaded) => isLoaded
    ? {
        kind: 'GALLERY',
        title: current.title,
        coverUrl: current.coverUrl || current.images[0]?.thumbnailUrl || current.images[0]?.sourceUrl || null,
        authorName: current.author.nickname,
        authorAvatarUrl: current.author.avatarUrl,
        metaBadge: current.images.length ? `${current.images.length}P` : null,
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
    title: () => current.value.title || t('pages.gallery.title'),
    description: () => richTextToPlainText(current.value.summary || current.value.bodyHtml).slice(0, 155) || t('pages.gallery.description'),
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
</script>

<template>
  <div>
    <ContentDetailLayout
      :focus-mode="isRatingRestricted"
      :load-error="loaded ? undefined : error"
      :failure-message="t('gallery.detail.loadFailed')" :not-found-message="t('gallery.detail.notFound')"
      :retry="refreshInitialDetail" page-test-id="gallery-detail-page" main-test-id="gallery-detail-main" sidebar-test-id="gallery-detail-sidebar" sidebar-class="hidden lg:block"
    >
      <template #actions>
        <ArticleActionRail :actions="detail.actions" :show-report="!isAuthorSelf" :active-keys="activeKeys" :busy-keys="busyKeys" :loading="showSkeleton" i18n-namespace="gallery.detail.actions" @action="p => p.key === 'report' ? report.open({ targetType: 'ARTICLE', targetId: id }) : p.key === 'download' ? contentDownload.open(detail.downloadGroups ?? []) : handleAction(p)" />
      </template>

      <ContentRatingGate v-if="isRatingRestricted" />

      <template v-else-if="loaded && !isRatingRestricted">
        <ContentDetailHeader
          test-id-prefix="gallery-detail"
          :type="detail.type"
          :title="detail.title"
          :published-at="detail.publishedAt"
          :views="detail.views"
          :likes="actionCount('like') ?? detail.likes"
        />

        <!-- 图集核心展示舞台（无图片时不渲染顶部空舞台，直接进入作者栏与作品说明） -->
        <GalleryImageCollection
          v-if="detail.images.length > 0"
          :images="detail.images"
          :layout-style="detail.layoutStyle"
          :title="detail.title"
        />

        <AuthorCompactBar v-if="hasAuthor" :author="detail.author" i18n-prefix="gallery.detail" :follow-busy="followBusy" :is-self="isAuthorSelf" :compose-disabled="composeDisabled" @follow-toggle="handleFollowToggle" @direct-message="handleDirectMessage" @compose-article="handleComposeArticle" @view-user-center="handleViewUserCenter" @view-author="handleViewAuthor" />

        <!-- 图集作品说明与标签卡片 -->
        <section data-testid="gallery-description-surface" class="rounded-[var(--md-sys-shape-extra-large)] bg-white p-5 text-base text-slate-600 dark:bg-slate-900 dark:text-slate-300">
          <h2 class="sr-only">
            {{ t('gallery.detail.descriptionTitle') }}
          </h2>
          <RichTextContent v-if="detail.bodyHtml" :html="detail.bodyHtml" variant="reading">
            <template #empty>
              {{ t('gallery.detail.emptyBody') }}
            </template>
          </RichTextContent>
          <EmptyState v-else compact icon="i-lucide-file-text" :message="t('gallery.detail.emptyBody')" />

          <ContentTaxonomyList v-if="detail.taxonomy?.length" data-testid="gallery-detail-taxonomy" class="mt-5" :terms="detail.taxonomy" section-path="/gallery" />
          <ContentTagList v-if="detail.tags.length" :class="detail.taxonomy?.length ? 'mt-3' : 'mt-5'" :tags="detail.tags" />
        </section>
      </template>

      <!-- 骨架占位 -->
      <div v-else-if="!isRatingRestricted" data-testid="gallery-detail-skeleton" class="space-y-5" aria-hidden="true">
        <ContentDetailHeader loading test-id-prefix="gallery-detail" :type="detail.type" />
        <div class="columns-2 gap-3.5 rounded-[var(--md-sys-shape-extra-large)] bg-white p-4 dark:bg-slate-900 sm:columns-3">
          <div v-for="image in 8" :key="image" class="mb-3 animate-pulse break-inside-avoid rounded-[var(--md-sys-shape-large)] bg-slate-100 dark:bg-slate-800" :class="image % 3 === 0 ? 'aspect-square' : 'aspect-[4/5]'" />
        </div>
        <AuthorCompactBar :author="detail.author" i18n-prefix="gallery.detail" loading />
      </div>

      <!-- 评论区 -->
      <LoadErrorState v-if="commentsError" compact :pending="commentsPending" retry-test-id="comments-retry" @retry="retrySection('comments')" />
      <CommentPanel v-if="!isRatingRestricted && !commentsError" deletable editable :pinnable="isAuthorSelf" reportable mentionable multiline :comments="detail.comments" i18n-prefix="gallery.detail" :total-count="commentTotalCount" :submitting="commentSubmitting" :has-more="commentHasMore" :loading-more="commentLoadingMore" :liking-ids="commentLikingIds" :expanding-ids="commentExpandingIds" :pinning-ids="commentPinningIds" :editing-ids="commentEditingIds" :target-comment-id="targetCommentId" :loading="showSkeleton || commentsPending" :allow-creation="siteSettings.settings.value.content.allowComments" :sort="commentSort" :on-submit-comment="submitComment" @comment-expand-children="expandCommentChildren" @comment-like="toggleCommentLike" @comment-delete="deleteComment" @comment-edit="handleCommentEdit" @comment-pin="handleCommentPin" @load-more="loadMoreComments" @sort-change="handleCommentSortChange" @view-user="handleViewUser" @comment-report="({ commentId }) => report.open({ targetType: 'COMMENT', targetId: commentId })" />

      <template v-if="!isRatingRestricted" #sidebar>
        <!-- 作者信息卡片 -->
        <AuthorProfileCard v-if="hasAuthor || showSkeleton" :author="detail.author" i18n-prefix="gallery.detail" :follow-busy="followBusy" :is-self="isAuthorSelf" :compose-disabled="composeDisabled" :loading="showSkeleton" @follow-toggle="handleFollowToggle" @direct-message="handleDirectMessage" @compose-article="handleComposeArticle" @view-user-center="handleViewUserCenter" @view-author="handleViewAuthor" />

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
