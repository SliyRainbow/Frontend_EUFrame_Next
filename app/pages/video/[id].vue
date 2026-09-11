<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useRoute } from '#imports'
import { safeImageUrl } from '../../composables/ui/useSafeUrl'
import ArticleActionRail from '../../components/content/common/ArticleActionRail.vue'
import VideoPlayerPanel from '../../components/content/detail/VideoPlayerPanel.vue'
import AuthorCompactBar from '../../components/content/detail/AuthorCompactBar.vue'
import VideoEpisodeScroller from '../../components/content/detail/VideoEpisodeScroller.vue'
import AuthorProfileCard from '../../components/content/detail/AuthorProfileCard.vue'
import VideoEpisodeList from '../../components/content/detail/VideoEpisodeList.vue'
import ContentRecommendationList from '../../components/content/detail/ContentRecommendationList.vue'
import CommentPanel from '../../components/content/detail/CommentPanel.vue'
import ReportDialog from '../../components/common/ReportDialog.vue'
import { useReportDialog } from '../../composables/moderation/useReportDialog'
import { useContentDownload } from '../../composables/content/useContentDownload'
import ContentDownloadDialog from '../../components/content/detail/ContentDownloadDialog.vue'
import ArticleRichText from '../../components/content/detail/ArticleRichText.vue'
import ContentDetailLayout from '../../components/content/detail/ContentDetailLayout.vue'
import ContentRatingGate from '../../components/content/detail/ContentRatingGate.vue'
import { useVideoDetailPage } from '../../composables/content/useVideoDetailPage'

const {
  t,
  detail,
  activeActionKeys,
  busyKeys,
  showSkeleton,
  handlePageAction,
  showErrorState,
  errorMessage,
  isRatingRestricted,
  retryDetail,
  hasTitle,
  titleLikeCount,
  playerPanelRef,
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
  commentLikingIds,
  commentsPending,
  commentSort,
  handleCommentSubmit,
  handleCommentLike,
  handleLoadMoreComments,
  handleCommentSortChange,
  handleViewUser,
  hasPromotion
} = useVideoDetailPage()

const { locale } = useI18n()
function categoryLabel(term: { termNameZh: string; termNameEn: string }): string {
  return locale.value.startsWith('zh') ? term.termNameZh : (term.termNameEn || term.termNameZh)
}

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

        <div
          v-if="showErrorState"
          data-testid="video-detail-error"
          class="flex flex-col items-start gap-3 rounded-xl border border-red-100 bg-red-50/70 p-5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
        >
          <div class="inline-flex items-center gap-2 font-semibold">
            <UIcon name="i-lucide-circle-alert" class="size-4" />
            {{ errorMessage }}
          </div>
          <button
            data-testid="video-detail-retry"
            type="button"
            class="rounded-full border border-red-200 bg-white px-3.5 py-1 text-xs font-semibold text-red-600 transition hover:bg-red-50 dark:border-red-900 dark:bg-slate-900 dark:text-red-300"
            @click="retryDetail()"
          >
            {{ t('video.detail.retry') }}
          </button>
        </div>

        <header v-if="hasTitle" class="space-y-2.5">
          <h1 data-testid="video-detail-title" class="text-[1.75rem] font-extrabold leading-tight text-slate-950 dark:text-slate-100">
            {{ detail.title }}
          </h1>
          <div class="flex flex-wrap items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
            <span class="rounded bg-blue-50 px-2.5 py-1 text-[0.6875rem] font-bold text-blue-600 dark:bg-blue-950/50 dark:text-blue-300">{{ detail.type }}</span>
            <span v-if="detail.publishedAt">{{ detail.publishedAt }}</span>
            <span v-if="detail.views" class="inline-flex items-center gap-1"><UIcon name="i-lucide-eye" class="size-4" />{{ detail.views }}</span>
            <span v-if="titleLikeCount" class="inline-flex items-center gap-1"><UIcon name="i-lucide-thumbs-up" class="size-4" />{{ titleLikeCount }}</span>
          </div>
        </header>

        <header v-else-if="showSkeleton" data-testid="video-detail-title-skeleton" class="space-y-2.5" aria-hidden="true">
          <div class="h-7 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          <div class="flex gap-2">
            <div class="h-4 w-12 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            <div class="h-4 w-20 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            <div class="h-4 w-16 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          </div>
        </header>

        <VideoPlayerPanel
          ref="playerPanelRef"
          :player="detail.player"
          :danmaku="detail.danmaku"
          :watching="watching"
          :can-send-danmaku="isAuthenticated && siteSettings.settings.value.content.allowDanmaku"
          :registration-allowed="siteSettings.settings.value.registration.allowRegistration"
          @danmaku-send="handleDanmakuSend"
          @request-auth="handleRequestAuth"
        />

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
        <VideoEpisodeScroller v-if="hasEpisodes" :episodes="detail.episodes" @episode-select="handleEpisodeSwitch" />

        <section v-if="hasDescription" class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 text-base text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          <!-- 文章正文统一通过 ArticleRichText 的白名单清洗后渲染。 -->
          <ArticleRichText v-if="detail.description" :html="detail.description">
            <template #empty>
              {{ t('video.detail.emptyDescription') }}
            </template>
          </ArticleRichText>
          <p v-else class="text-slate-400 dark:text-slate-500">{{ t('video.detail.emptyDescription') }}</p>
          <div v-if="detail.taxonomy?.length" class="mt-4 flex flex-wrap gap-2.5" data-testid="video-detail-taxonomy">
            <NuxtLink
              v-for="term in detail.taxonomy"
              :key="term.termId"
              :to="{ path: '/video', query: { category: term.termKey } }"
              class="rounded-full bg-[var(--md-sys-color-secondary-container)] px-3.5 py-1.5 text-sm font-medium text-[var(--md-sys-color-on-secondary-container)] transition hover:opacity-90"
            >
              {{ categoryLabel(term) }}
            </NuxtLink>
          </div>
          <div v-if="detail.tags.length" class="mt-4 flex flex-wrap gap-2.5">
            <span v-for="tag in detail.tags" :key="tag" class="rounded-full bg-slate-50 px-3.5 py-1.5 text-sm text-slate-500 dark:bg-slate-800 dark:text-slate-300">{{ tag }}</span>
          </div>
        </section>
        <!-- 简介/标签骨架：跟真简介区域同高，避免加载完成后页面突然抖动 -->
        <section
          v-else-if="showSkeleton"
          data-testid="video-detail-description-skeleton"
          class="space-y-2.5 rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          aria-hidden="true"
        >
          <div class="h-4 w-full animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          <div class="h-4 w-11/12 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          <div class="h-4 w-3/4 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        </section>

        <ContentRecommendationList
          v-if="hasRecommendations || recommendationsPending"
          class="lg:hidden"
          :items="detail.recommendations"
          layout="horizontal"
          :loading="recommendationsPending"
        />

        <CommentPanel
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
          :loading="showSkeleton || commentsPending"
          :allow-creation="siteSettings.settings.value.content.allowComments"
          :sort="commentSort"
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
        <section class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          <h2 class="mb-3 text-base font-bold text-slate-900 dark:text-slate-100">{{ t('video.detail.contentInfo') }}</h2>
          <div class="rounded-lg bg-emerald-50 px-3.5 py-2.5 font-semibold text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300">
            {{ t('video.detail.resourceBanner') }}
          </div>
        </section>
        <ContentRecommendationList v-if="hasRecommendations || showSkeleton || recommendationsPending" class="hidden lg:block" :items="detail.recommendations" :loading="showSkeleton || recommendationsPending" />
        <section v-if="hasPromotion" data-testid="video-detail-promotion" class="relative min-h-56 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-slate-950 p-6 text-white">
          <img class="absolute inset-0 h-full w-full object-cover opacity-70" :src="safeImageUrl(detail.promotionImageUrl)" alt="">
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
