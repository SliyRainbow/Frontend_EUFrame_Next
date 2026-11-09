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
import { htmlContainsImage } from '../../features/content/presentation/content-detail-presentation'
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
import { useContentDetailFailureNotice } from '../../composables/content/useContentDetailFailureNotice'
import { useViewHistoryRecording } from '../../composables/recommendation/useViewHistoryRecording'
import ContentDetailHeader from '../../components/content/detail/ContentDetailHeader.vue'
import ContentCoverBanner from '../../components/content/detail/ContentCoverBanner.vue'
import ContentTagList from '../../components/content/detail/ContentTagList.vue'
import ArticleRichText from '../../components/content/detail/ArticleRichText.vue'
import ArticleActionRail from '../../components/content/common/ArticleActionRail.vue'
import AuthorCompactBar from '../../components/content/detail/AuthorCompactBar.vue'
import AuthorProfileCard from '../../components/content/detail/AuthorProfileCard.vue'
import ContentRecommendationList from '../../components/content/detail/ContentRecommendationList.vue'
import CommentPanel from '../../components/content/detail/CommentPanel.vue'
import ReportDialog from '../../components/common/ReportDialog.vue'
import { useReportDialog } from '../../composables/moderation/useReportDialog'
import { useContentDownload } from '../../composables/content/useContentDownload'
import { useGameDownloadLinks } from '../../composables/content/useGameDownloadLinks'
import ContentDownloadDialog from '../../components/content/detail/ContentDownloadDialog.vue'

const { t } = useI18n()
const route = useRoute()
const config = useRuntimeConfig()
const { isAuthenticated, sessionKey } = useAuthSession()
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
    fetcher: options.fetcher
  }))
}

const { data: initialDetail, error: initialError, refresh: refreshInitialDetail } = useAsyncData(
  computed(() => `game-detail:${id.value}:${sessionKey.value}`),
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
const { detail, loaded, commentsPending, recommendationsPending, error: clientError, loadDeferred } = useGameDetail(id, {
  apiBase: apiBase.value,
  initialDetail,
  viewerKey: sessionKey,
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
// 取不到数据就一直停在骨架屏：页面不渲染独立错误块，异常只通过 toast 告知，
// 这样五类详情页在失败时的结构完全一致（不会出现某些页面还露着播放器/评论区）。
const showSkeleton = computed(() => !loaded.value)
const hasAuthor = computed(() => Boolean(detail.value.author.id))
/** 正文里已经嵌着这张封面就不在标题下再放一次 */
const showCover = computed(() => Boolean(detail.value.coverUrl) && !htmlContainsImage(detail.value.coverUrl, detail.value.bodyHtml))
useContentDetailFailureNotice(initialError, 'game.detail')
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
  onSubmitSuccess: () => {
    feedback.success(t('feedback.actions.commentPosted'))
    void refreshInitialDetail()
  },
  onError: value => feedback.error(value instanceof Error ? value : t('feedback.actions.commentFailed')),
  onCommentsClosed: () => siteSettings.refresh()
})

const {
  followBusy, isAuthorSelf, handleFollowToggle, handleDirectMessage, handleComposeArticle,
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

const platformLabels = computed(() => [...new Set(detail.value.releases.flatMap(release => [...release.packages, ...release.links].map(item => item.platform)))].filter(platform => platform !== 'OTHER').map(platform => t(`game.detail.platforms.${platform}`)).join(' · '))
const report = useReportDialog()
const contentDownload = useContentDownload()
const gameLinks = useGameDownloadLinks()
</script>

<template>
  <div>
    <ContentDetailLayout
      :focus-mode="isRatingRestricted" page-test-id="game-detail-page" main-test-id="game-detail-main" sidebar-test-id="game-detail-sidebar" sidebar-class="hidden lg:block">
      <template #actions>
        <ArticleActionRail :actions="detail.actions" :show-report="!isAuthorSelf" :active-keys="activeKeys" :busy-keys="busyKeys" :loading="showSkeleton" i18n-namespace="game.detail.actions" @action="p => p.key === 'report' ? report.open({ targetType: 'ARTICLE', targetId: id }) : p.key === 'download' ? contentDownload.open(detail.downloadGroups ?? []) : handleAction(p)" />
      </template>

      <ContentRatingGate v-if="isRatingRestricted" />

      <template v-else-if="loaded && !isRatingRestricted">
        <ContentDetailHeader
          test-id-prefix="game-detail"
          :type="detail.type"
          :title="detail.title"
          :facts="detail.facts"
          :published-at="detail.publishedAt"
          :views="detail.views"
          :likes="actionCount('like') ?? detail.likes"
          :summary="detail.summary"
        >
          <template #meta>
            <span v-if="detail.releases[0]?.versionName" class="inline-flex items-center gap-1"><UIcon name="i-lucide-tag" class="size-4" />{{ t('contentMeta.version', { version: detail.releases[0].versionName }) }}</span>
            <span v-if="platformLabels" data-testid="game-detail-platforms" class="inline-flex min-w-0 items-center gap-1"><UIcon name="i-lucide-monitor-smartphone" class="size-4 shrink-0" />{{ platformLabels }}</span>
          </template>
        </ContentDetailHeader>
        <ContentCoverBanner v-if="showCover" data-testid="game-detail-cover" :url="detail.coverUrl" :alt="detail.title" :width="detail.coverWidth" :height="detail.coverHeight" />
        <AuthorCompactBar v-if="hasAuthor" :author="detail.author" i18n-prefix="game.detail" :follow-busy="followBusy" :is-self="isAuthorSelf" @follow-toggle="handleFollowToggle" @direct-message="handleDirectMessage" @compose-article="handleComposeArticle" @view-user-center="handleViewUserCenter" @view-author="handleViewAuthor" />
        <!-- 下载在操作栏的下载弹窗里（文件、网盘链接、版本说明），正文列不再另列一份 -->
        <!-- 与视频、音乐详情页同一种白色区块，标签同样放在区块末尾；老站正文自带「介绍」之类的标题，这里的标题只给读屏 -->
        <article data-testid="game-description-surface" class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 class="sr-only">{{ t('game.detail.descriptionTitle') }}</h2>
          <ArticleRichText :html="detail.bodyHtml" variant="reading">
            <template #empty>{{ t('game.detail.emptyBody') }}</template>
          </ArticleRichText>
          <ContentTagList v-if="detail.tags.length" data-testid="game-detail-tags" class="mt-5" :tags="detail.tags" />
        </article>
      </template>

      <div v-else-if="!isRatingRestricted" data-testid="game-detail-skeleton" class="space-y-5" aria-hidden="true">
        <ContentDetailHeader loading test-id-prefix="game-detail" :type="detail.type" />
        <div class="aspect-square w-full animate-pulse rounded-[var(--md-sys-shape-large)] bg-slate-200 dark:bg-slate-800" />
        <div class="space-y-3 rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><div v-for="line in 8" :key="line" class="h-4 animate-pulse rounded bg-slate-200 dark:bg-slate-800" :class="line % 3 === 0 ? 'w-4/5' : 'w-full'" /></div>
      </div>

      <CommentPanel v-if="!isRatingRestricted" reportable mentionable multiline :comments="detail.comments" i18n-prefix="game.detail" :total-count="commentTotalCount" :submitting="commentSubmitting" :has-more="commentHasMore" :loading-more="commentLoadingMore" :liking-ids="commentLikingIds" :target-comment-id="targetCommentId" :loading="showSkeleton || commentsPending" :allow-creation="siteSettings.settings.value.content.allowComments" :sort="commentSort" @comment-submit="submitComment" @comment-like="toggleCommentLike" @load-more="loadMoreComments" @sort-change="handleCommentSortChange" @view-user="handleViewUser" @comment-report="({ commentId }) => report.open({ targetType: 'COMMENT', targetId: commentId })" />

      <template v-if="!isRatingRestricted" #sidebar>
        <AuthorProfileCard v-if="hasAuthor || showSkeleton" :author="detail.author" i18n-prefix="game.detail" :follow-busy="followBusy" :is-self="isAuthorSelf" :loading="showSkeleton" @follow-toggle="handleFollowToggle" @direct-message="handleDirectMessage" @compose-article="handleComposeArticle" @view-user-center="handleViewUserCenter" @view-author="handleViewAuthor" />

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
