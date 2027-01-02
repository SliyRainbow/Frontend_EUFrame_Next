<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRoute } from '#imports'
import ArticleActionRail from '../../components/content/common/ArticleActionRail.vue'
import VideoPlayerPanel from '../../components/content/detail/VideoPlayerPanel.vue'
import AuthorCompactBar from '../../components/content/detail/AuthorCompactBar.vue'
import AuthorProfileCard from '../../components/content/detail/AuthorProfileCard.vue'
import VideoEpisodeList from '../../components/content/detail/VideoEpisodeList.vue'
import VideoDanmakuList from '../../components/content/detail/VideoDanmakuList.vue'
import ContentRecommendationList from '../../components/content/detail/ContentRecommendationList.vue'
import { useReportDialog } from '../../composables/moderation/useReportDialog'
import { useContentDownload } from '../../composables/content/useContentDownload'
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
  activeEpisodeId,
  apiBase,
  autoplayNext,
  setAutoplayNext,
  autoplayCountdown,
  handlePlayerEnded,
  cancelAutoplayCountdown,
  playNextNow,
  handleDanmakuSeek,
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
} = useVideoDetailPage()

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
          :resource-id="detail.id"
          :episode-id="activeEpisodeId"
          :danmaku="windowDanmaku"
          :watching="watching"
          :can-send-danmaku="isAuthenticated && siteSettings.settings.value.content.allowDanmaku"
          :registration-allowed="siteSettings.settings.value.registration.allowRegistration"
          @danmaku-send="handleDanmakuSend"
          @time-change="handlePlaybackTime"
          @request-auth="handleRequestAuth"
          @ended="handlePlayerEnded"
        />

        <div
          v-if="autoplayCountdown"
          data-testid="autoplay-countdown-banner"
          role="status"
          aria-live="polite"
          class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] px-4 py-3 text-sm"
        >
          <span class="min-w-0 flex-1 text-[var(--md-sys-color-on-surface)]">
            {{ t('video.detail.autoplay.countdownNotice', { title: autoplayCountdown.episode.title, seconds: autoplayCountdown.remainingSeconds }) }}
          </span>
          <div class="flex shrink-0 items-center gap-2">
            <button
              data-testid="autoplay-play-now-button"
              type="button"
              class="rounded-full bg-[var(--md-sys-color-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--md-sys-color-on-primary)] transition hover:opacity-90"
              @click="playNextNow"
            >
              {{ t('video.detail.autoplay.playNow') }}
            </button>
            <button
              data-testid="autoplay-cancel-button"
              type="button"
              class="rounded-full bg-[var(--md-sys-color-surface-container-highest)] px-3.5 py-1.5 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] transition hover:text-[var(--md-sys-color-on-surface)]"
              @click="cancelAutoplayCountdown"
            >
              {{ t('video.detail.autoplay.cancel') }}
            </button>
          </div>
        </div>

        <AuthorCompactBar
          v-if="hasAuthor || showSkeleton"
          :author="detail.author"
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
        <div v-if="hasEpisodes" data-testid="mobile-episode-list" class="lg:hidden">
          <VideoEpisodeList
            :episodes="detail.episodes"
            :autoplay-next="autoplayNext"
            @episode-select="handleEpisodeSwitch"
            @update:autoplay-next="setAutoplayNext"
          />
        </div>

        <ContentDescription
          v-if="hasDescription || showSkeleton || !detail.player.sourceUrl"
          test-id-prefix="video-detail"
          :html="detail.description"
          :loading="showSkeleton"
          :empty-text="!detail.player.sourceUrl ? t('video.detail.emptyDescription') : ''"
        >
          <ContentTaxonomyList v-if="detail.taxonomy?.length" data-testid="video-detail-taxonomy" :terms="detail.taxonomy" section-path="/video" />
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
          :total-count="commentTotalCount"
          :submitting="commentSubmitting"
          :has-more="commentHasMore"
          :loading-more="commentLoadingMore"
          :target-comment-id="targetCommentId"
          :liking-ids="commentLikingIds"
          :expanding-ids="commentExpandingIds"
          :pinning-ids="commentPinningIds"
          :editing-ids="commentEditingIds"
          :loading="showSkeleton || commentsPending"
          :allow-creation="siteSettings.settings.value.content.allowComments"
          :sort="commentSort"
          :on-submit-comment="handleCommentSubmit"
          @comment-expand-children="expandCommentChildren"
          @comment-like="handleCommentLike"
          @comment-delete="handleCommentDelete"
          @comment-edit="handleCommentEdit"
          @comment-pin="handleCommentPin"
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
            :compose-disabled="composeDisabled"
            :loading="showSkeleton"
            @follow-toggle="handleFollowToggle"
            @direct-message="handleDirectMessage"
            @compose-article="handleComposeArticle"
            @view-user-center="handleViewUserCenter"
            @view-author="handleViewAuthor"
          />
        </div>
        <div v-if="hasEpisodes" data-testid="desktop-episode-list" class="hidden lg:block">
          <VideoEpisodeList
            :episodes="detail.episodes"
            :autoplay-next="autoplayNext"
            @episode-select="handleEpisodeSwitch"
            @update:autoplay-next="setAutoplayNext"
          />
        </div>
        <VideoDanmakuList
          v-if="!showSkeleton && detail.player.sourceUrl && activeEpisodeId"
          :episode-id="activeEpisodeId"
          :api-base="apiBase"
          @seek="handleDanmakuSeek"
        />
        <LoadErrorState v-if="recommendationsError" compact :pending="recommendationsPending" retry-test-id="recommendations-retry" @retry="retrySection('recommendations')" />
        <ContentRecommendationList v-if="hasRecommendations || showSkeleton || recommendationsPending" class="hidden lg:block" :items="detail.recommendations" :loading="showSkeleton || recommendationsPending" />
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
