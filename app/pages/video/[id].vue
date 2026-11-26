<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import { computed } from 'vue'
import { useRoute } from '#imports'
import { safeImageUrl } from '../../utils/safe-url'
import ArticleActionRail from '../../components/content/common/ArticleActionRail.vue'
import VideoPlayerPanel from '../../components/content/detail/VideoPlayerPanel.vue'
import AuthorCompactBar from '../../components/content/detail/AuthorCompactBar.vue'
import AuthorProfileCard from '../../components/content/detail/AuthorProfileCard.vue'
import VideoEpisodeList from '../../components/content/detail/VideoEpisodeList.vue'
import ContentRecommendationList from '../../components/content/detail/ContentRecommendationList.vue'
import CommentPanel from '../../components/content/detail/CommentPanel.vue'
import ReportDialog from '../../components/common/ReportDialog.vue'
import { useReportDialog } from '../../composables/moderation/useReportDialog'
import { useContentDownload } from '../../composables/content/useContentDownload'
import ContentDownloadDialog from '../../components/content/detail/ContentDownloadDialog.vue'
import ContentDescription from '../../components/content/detail/ContentDescription.vue'
import ContentDetailLayout from '../../components/content/detail/ContentDetailLayout.vue'
import ContentDetailHeader from '../../components/content/detail/ContentDetailHeader.vue'
import ContentTagList from '../../components/content/detail/ContentTagList.vue'
import ContentTaxonomyList from '../../components/content/detail/ContentTaxonomyList.vue'
import ContentRatingGate from '../../components/content/detail/ContentRatingGate.vue'
import { useVideoDetailPage } from '../../composables/content/useVideoDetailPage'

const {
  t,
  detail,
  activeActionKeys,
  busyKeys,
  showSkeleton,
  loaded, error, refreshInitialDetail,
  handlePageAction,
  isRatingRestricted,
  hasTitle,
  titleLikeCount,
  playerPanelRef,
  windowDanmaku,
  handlePlaybackTime,
  watching,
  isAuthenticated,
  siteSettings,
  handleDanmakuSend,
  handleRequestAuth,
  hasAuthor,
  followBusy,
  isAuthorSelf,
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
  commentLikingIds, commentExpandingIds, expandCommentChildren,
  commentsPending, commentsError, recommendationsError, retrySection,
  commentSort,
  handleCommentSubmit,
  handleCommentLike,
  handleLoadMoreComments,
  handleCommentSortChange,
  handleViewUser,
  hasPromotion
} = useVideoDetailPage()

const report = useReportDialog()
const contentDownload = useContentDownload()
const reportRoute = useRoute()
/** 举报目标 id 取路由参数：本页 detail 由 composable 托管，不单独暴露 id。 */
const reportArticleId = computed(() => {
  const raw = reportRoute.params.id
  return String(Array.isArray(raw) ? raw[0] : raw ?? '')
})
</script>

<template>
  <div>
    <ContentDetailLayout
      :focus-mode="isRatingRestricted"
      :load-error="loaded ? undefined : error"
      :failure-message="t('video.detail.loadFailed')" :not-found-message="t('video.detail.notFound')"
      :retry="refreshInitialDetail"
      page-test-id="video-detail-page"
      main-test-id="video-detail-main"
      sidebar-test-id="video-detail-sidebar"
    >
      <template #actions>
        <ArticleActionRail
          :actions="detail.actions"
          :show-report="!isAuthorSelf"
          :active-keys="activeActionKeys"
          :busy-keys="busyKeys"
          :loading="showSkeleton"
          @action="p => p.key === 'report' ? report.open({ targetType: 'ARTICLE', targetId: reportArticleId }) : p.key === 'download' ? contentDownload.open(detail.downloadGroups ?? []) : handlePageAction(p)"
        />
      </template>

        <ContentRatingGate v-if="isRatingRestricted" />
        <template v-else>


        <ContentDetailHeader
          v-if="hasTitle || showSkeleton"
          test-id-prefix="video-detail"
          :type="detail.type"
          :loading="!hasTitle"
          :title="detail.title"
          :published-at="detail.publishedAt"
          :views="detail.views"
          :likes="titleLikeCount"
        />

        <VideoPlayerPanel
          v-if="showSkeleton || detail.player.sourceUrl"
          ref="playerPanelRef"
          :player="{ ...detail.player, danmakuCount: windowDanmaku.length }"
          :danmaku="windowDanmaku"
          :watching="watching"
          :can-send-danmaku="isAuthenticated && siteSettings.settings.value.content.allowDanmaku"
          :registration-allowed="siteSettings.settings.value.registration.allowRegistration"
          @danmaku-send="handleDanmakuSend"
          @time-change="handlePlaybackTime"
          @request-auth="handleRequestAuth"
        />
        <EmptyState v-else data-testid="video-player-empty" icon="i-lucide-film" :title="t('video.detail.emptySourceTitle')" :message="t('video.detail.emptySource')" />

        <AuthorCompactBar
          v-if="hasAuthor || showSkeleton"
          :author="detail.author"
          :follow-busy="followBusy"
          :is-self="isAuthorSelf"
          :loading="showSkeleton"
          @follow-toggle="handleFollowToggle"
          @direct-message="handleDirectMessage"
          @compose-article="handleComposeArticle"
          @view-user-center="handleViewUserCenter"
          @view-author="handleViewAuthor"
        />
        <div v-if="hasEpisodes" data-testid="mobile-episode-list" class="lg:hidden">
          <VideoEpisodeList :episodes="detail.episodes" @episode-select="handleEpisodeSwitch" />
        </div>

        <ContentDescription
          v-if="hasDescription || showSkeleton"
          test-id-prefix="video-detail"
          :html="detail.description"
          :loading="showSkeleton"
        >
          <ContentTaxonomyList v-if="detail.taxonomy?.length" data-testid="video-detail-taxonomy" :terms="detail.taxonomy" section-path="/video" />
          <ContentTagList v-if="detail.tags.length" :tags="detail.tags" />
        </ContentDescription>


        <LoadErrorState v-if="commentsError" compact :pending="commentsPending" retry-test-id="comments-retry" @retry="retrySection('comments')" />
        <CommentPanel
          v-if="!commentsError"
          reportable
          mentionable
          multiline
          :comments="detail.comments"
          :total-count="commentTotalCount"
          :submitting="commentSubmitting"
          :has-more="commentHasMore"
          :loading-more="commentLoadingMore"
          :target-comment-id="targetCommentId"
          :liking-ids="commentLikingIds"
          :expanding-ids="commentExpandingIds" :loading="showSkeleton || commentsPending"
          :allow-creation="siteSettings.settings.value.content.allowComments"
          :sort="commentSort"
          @comment-expand-children="expandCommentChildren"
          @comment-submit="handleCommentSubmit"
          @comment-like="handleCommentLike"
          @load-more="handleLoadMoreComments"
          @sort-change="handleCommentSortChange"
          @comment-report="({ commentId }) => report.open({ targetType: 'COMMENT', targetId: commentId })"
          @view-user="handleViewUser"
        />
        </template>
      <template v-if="!isRatingRestricted" #sidebar>
        <div v-if="hasAuthor || showSkeleton" data-testid="desktop-author-profile" class="hidden lg:block">
          <AuthorProfileCard
            :author="detail.author"
            :follow-busy="followBusy"
            :is-self="isAuthorSelf"
            :loading="showSkeleton"
            @follow-toggle="handleFollowToggle"
            @direct-message="handleDirectMessage"
            @compose-article="handleComposeArticle"
            @view-user-center="handleViewUserCenter"
            @view-author="handleViewAuthor"
          />
        </div>
        <div v-if="hasEpisodes" data-testid="desktop-episode-list" class="hidden lg:block">
          <VideoEpisodeList :episodes="detail.episodes" @episode-select="handleEpisodeSwitch" />
        </div>
        <LoadErrorState v-if="recommendationsError" compact :pending="recommendationsPending" retry-test-id="recommendations-retry" @retry="retrySection('recommendations')" />
        <ContentRecommendationList v-if="hasRecommendations || showSkeleton || recommendationsPending" class="hidden lg:block" :items="detail.recommendations" :loading="showSkeleton || recommendationsPending" />
        <section v-if="hasPromotion" data-testid="video-detail-promotion" class="relative min-h-56 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-slate-950 p-6 text-white">
          <img loading="lazy" decoding="async" class="absolute inset-0 h-full w-full object-cover opacity-70" :src="safeImageUrl(detail.promotionImageUrl)" alt="">
          <div class="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/30 to-transparent" />
          <div class="relative mt-20">
            <span class="rounded bg-white/10 px-2.5 py-1 text-xs">{{ t('video.detail.promotionTag') }}</span>
            <h2 class="mt-3 text-xl font-bold">{{ t('video.detail.promotionTitle') }}</h2>
            <p class="mt-2 text-sm text-white/70">{{ t('video.detail.promotionSubtitle') }}</p>
          </div>
        </section>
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
