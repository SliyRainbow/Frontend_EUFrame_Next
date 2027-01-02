<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useMusicDetail } from '../../composables/content/useMusicDetail'
import { useContentDetailPage } from '../../composables/content/useContentDetailPage'
import { useMusicPlayer } from '../../composables/music/useMusicPlayer'
import type { AudioPlayerController } from '../../composables/music/useAudioPlayer'
import { richTextToPlainText } from '../../features/content/presentation/richTextSanitizer'
import { mapContentArticleToMusicDetail } from '../../features/content/presentation/musicDetail'
import MusicPlayer from '../../components/content/music/MusicPlayer.vue'
import AuthorCompactBar from '../../components/content/detail/AuthorCompactBar.vue'
import AuthorProfileCard from '../../components/content/detail/AuthorProfileCard.vue'
import { useReportDialog } from '../../composables/moderation/useReportDialog'
import { useContentDownload } from '../../composables/content/useContentDownload'
import ContentRecommendationList from '../../components/content/detail/ContentRecommendationList.vue'
import ContentDescription from '../../components/content/detail/ContentDescription.vue'
import ArticleActionRail from '../../components/content/common/ArticleActionRail.vue'
import ContentDetailLayout from '../../components/content/detail/ContentDetailLayout.vue'
import ContentDetailHeader from '../../components/content/detail/ContentDetailHeader.vue'
import ContentTagList from '../../components/content/detail/ContentTagList.vue'
import ContentTaxonomyList from '../../components/content/detail/ContentTaxonomyList.vue'
import ContentRatingGate from '../../components/content/detail/ContentRatingGate.vue'

const { t } = useI18n()
// 全局播放器：离开本页继续播放（迷你条常驻）。进入/刷新详情页时把当前
// 作品的队列预装载进全局队列，面板上的播放按钮直接接管全局播放。
const musicRuntime = useMusicPlayer()
const player = musicRuntime.player

const {
  id,
  siteSettings,
  detail,
  loaded,
  error,
  refreshInitialDetail,
  isRatingRestricted,
  showSkeleton,
  commentsPending,
  recommendationsPending,
  commentsError,
  recommendationsError,
  retrySection,
  commentHasMore,
  targetCommentId,
  activeKeys: activeActionKeys,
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
  toggleCommentLike: handleCommentLike,
  deleteComment: handleCommentDelete,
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
  asyncDataKeyPrefix: 'music-detail',
  mapArticle: (article, currentLocale) => mapContentArticleToMusicDetail(article, currentLocale),
  useDetail: (articleId, detailOptions) => useMusicDetail(articleId, detailOptions),
  messages: {
    notFound: () => t('music.detail.notFound'),
    // Preserve pre-existing raw i18n key payload during refactor; track localization cleanup separately.
    ratingRestricted: 'music.detail.ratingRestricted'
  },
  authorI18nPrefix: 'music.detail',
  // 放着这首切到别的标签页接着听，也算在听
  viewHistoryOptions: current => ({
    playing: () => player.playing.value && musicRuntime.meta.value?.articleId === current.value.id
  }),
  sharePayload: (current, isLoaded) => isLoaded
    ? {
        kind: 'MUSIC',
        title: current.title,
        coverUrl: current.coverUrl || null,
        authorName: current.artist || current.author.nickname,
        authorAvatarUrl: current.author.avatarUrl,
        metaBadge: current.album || (current.audioSources.length > 1 ? t('music.detail.posterTrackCount', { count: current.audioSources.length }) : null),
        summary: current.summary || richTextToPlainText(current.description),
        tags: current.tags,
        publishedAt: current.publishedAt
      }
    : null,
  seo: current => ({
    title: () => current.value.title || t('seo.music.title'),
    description: () => (current.value.summary.trim() || richTextToPlainText(current.value.description)).slice(0, 155) || t('seo.music.description'),
    image: () => current.value.coverUrl || null,
    ogType: 'article'
  })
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

const hasTitle = computed(() => detail.value.title.trim().length > 0)
// 正在放本作品的哪一首就显示哪一首的歌词，那一首没有就不显示；全局播放器放着别的作品时，面板显示本作品第一首
const activeLyrics = computed(() => {
  const playingHere = detail.value.audioSources.some(track => track.id === player.activeId.value)
  return playingHere ? detail.value.lyricsByTrackId[player.activeId.value] ?? null : detail.value.lyrics
})
const titleLikeCount = computed(() => actionCount('like'))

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
      :failure-message="t('music.detail.loadFailed')" :not-found-message="t('music.detail.notFound')"
      :retry="refreshInitialDetail" page-test-id="music-detail-page" sidebar-class="hidden lg:block"
    >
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
