<script setup lang="ts">
import { computed, onMounted, onServerPrefetch, ref, watch } from 'vue'
import { createError, useAsyncData, useI18n, useRequestFetch, useRoute, useRuntimeConfig } from '#imports'
import { useLiteratureDetail } from '../../../composables/content/useLiteratureDetail'
import { useArticleActions } from '../../../composables/content/useArticleActions'
import { useArticleComments } from '../../../composables/content/useArticleComments'
import { useContentAuthorActions } from '../../../composables/content/useContentAuthorActions'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useAuthNavigation } from '../../../composables/auth/useAuthNavigation'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSiteSettings } from '../../../composables/system/useSiteSettings'
import { useSeo } from '../../../composables/ui/useSeo'
import { richTextToPlainText } from '../../../features/content/presentation/rich-text-sanitizer'
import { htmlContainsImage } from '../../../features/content/presentation/content-detail-presentation'
import type { LiteratureDetailDTO } from '../../../features/content/model/literature-detail'
import { isArticleNotFoundError, isArticleRatingRestrictedError, ratingRestrictedErrorPayload, type ArticleDetailFetcher, type FetchArticleDetailOptions } from '../../../features/content/api/article-detail'
import { fetchContentArticle } from '../../../features/content/api/content-article'
import { fetchReadableLiteratureChapter } from '../../../features/content/api/literature-chapters'
import { mapContentArticleToLiteratureDetail } from '../../../features/content/presentation/content-literature-detail'
import {
  fetchArticleActionStatus,
  fetchArticleComments,
  setArticleCollected,
  setArticleLike
} from '../../../features/content/api/article-actions'
import ContentDetailLayout from '../../../components/content/detail/ContentDetailLayout.vue'
import ContentRatingGate from '../../../components/content/detail/ContentRatingGate.vue'
import { useContentDetailFailureNotice } from '../../../composables/content/useContentDetailFailureNotice'
import { useViewHistoryRecording } from '../../../composables/recommendation/useViewHistoryRecording'
import ContentDetailHeader from '../../../components/content/detail/ContentDetailHeader.vue'
import ContentCoverBanner from '../../../components/content/detail/ContentCoverBanner.vue'
import ContentTagList from '../../../components/content/detail/ContentTagList.vue'
import LiteratureTableOfContents from '../../../components/content/detail/LiteratureTableOfContents.vue'
import ArticleRichText from '../../../components/content/detail/ArticleRichText.vue'
import ArticleActionRail from '../../../components/content/common/ArticleActionRail.vue'
import AuthorCompactBar from '../../../components/content/detail/AuthorCompactBar.vue'
import AuthorProfileCard from '../../../components/content/detail/AuthorProfileCard.vue'
import ContentRecommendationList from '../../../components/content/detail/ContentRecommendationList.vue'
import CommentPanel from '../../../components/content/detail/CommentPanel.vue'
import ReportDialog from '../../../components/common/ReportDialog.vue'
import { useReportDialog } from '../../../composables/moderation/useReportDialog'
import { useContentDownload } from '../../../composables/content/useContentDownload'
import ContentDownloadDialog from '../../../components/content/detail/ContentDownloadDialog.vue'

const { t, locale } = useI18n()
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

/** 只有一章的作品在作品页直接读完，另取这一章的正文；多章作品只给目录 */
async function fetchPageBase(articleId: string, options: FetchArticleDetailOptions = {}): Promise<LiteratureDetailDTO> {
  const detail = mapContentArticleToLiteratureDetail(await fetchContentArticle(articleId, {
    baseURL: options.apiBase,
    signal: options.signal,
    fetcher: options.fetcher
  }))
  const [only, ...rest] = detail.chapters
  if (!only || rest.length) return detail
  const chapter = await fetchReadableLiteratureChapter(articleId, only.id, {
    apiBase: options.apiBase, signal: options.signal, fetcher: options.fetcher
  })
  return { ...detail, inlineChapter: { id: chapter.id, title: chapter.title, bodyHtml: chapter.bodyHtml } }
}

const { data: initialDetail, error: initialError, refresh: refreshInitialDetail } = useAsyncData(
  computed(() => `literature-detail:${id.value}:${sessionKey.value}`),
  async (_nuxtApp, context) => {
    try {
      return await fetchPageBase(id.value, { apiBase: apiBase.value, fetcher: requestFetch, signal: context.signal })
    } catch (error) {
      if (isArticleNotFoundError(error)) throw createError({ statusCode: 404, message: t('literature.detail.notFound') })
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
const { detail, loaded, commentsPending, recommendationsPending, error: clientError, loadDeferred } = useLiteratureDetail(id, {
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
    if (isArticleNotFoundError(initialError.value)) throw createError({ statusCode: 404, message: t('literature.detail.notFound') })
  })
}

const error = computed(() => clientError.value ?? initialError.value)
const isRatingRestricted = computed(() => isArticleRatingRestrictedError(error.value))
// 取不到数据就一直停在骨架屏：页面不渲染独立错误块，异常只通过 toast 告知，
// 这样五类详情页在失败时的结构完全一致（不会出现某些页面还露着播放器/评论区）。
const showSkeleton = computed(() => !loaded.value)
const hasAuthor = computed(() => Boolean(detail.value.author.id))
const hasIntro = computed(() => Boolean(richTextToPlainText(detail.value.bodyHtml).trim()) || /<(?:img\b|div\b[^>]*data-hide-locked)/i.test(detail.value.bodyHtml))
const formattedWords = computed(() => new Intl.NumberFormat(locale.value).format(detail.value.wordCount))
/** 多章作品从第一章读起；只有一章时正文就在作品页上，不需要入口 */
const firstChapterPath = computed(() => {
  const [first, ...rest] = detail.value.chapters
  return first && rest.length ? `/literature/${detail.value.id}/chapters/${first.id}` : ''
})
/** 正文里已经嵌着这张封面（老站的单篇常见）就不在标题下再放一次 */
const showCover = computed(() => Boolean(detail.value.coverUrl)
  && !htmlContainsImage(detail.value.coverUrl, detail.value.bodyHtml, detail.value.inlineChapter?.bodyHtml))
/** 单章作品的章节标题多半就是作品名（迁移来的单篇都是），重复就不再显示 */
const inlineChapterTitle = computed(() => {
  const chapter = detail.value.inlineChapter
  return chapter && chapter.title.trim() !== detail.value.title.trim() ? chapter.title : ''
})
useContentDetailFailureNotice(initialError, 'literature.detail')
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
} = useContentAuthorActions(detail, apiBase, 'literature.detail')

useSeo({
  title: () => detail.value.title || t('pages.literature.title'),
  description: () => richTextToPlainText(detail.value.summary || detail.value.bodyHtml || detail.value.inlineChapter?.bodyHtml).slice(0, 155) || t('pages.literature.description'),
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
const contentDownload = useContentDownload({ identity: id })
</script>

<template>
  <div>
    <ContentDetailLayout
      :focus-mode="isRatingRestricted" page-test-id="literature-detail-page" main-test-id="literature-detail-main" sidebar-test-id="literature-detail-sidebar" sidebar-class="hidden lg:block">
      <template #actions>
        <ArticleActionRail :actions="detail.actions" :show-report="!isAuthorSelf" :active-keys="activeKeys" :busy-keys="busyKeys" :loading="showSkeleton" i18n-namespace="literature.detail.actions" @action="p => p.key === 'report' ? report.open({ targetType: 'ARTICLE', targetId: id }) : p.key === 'download' ? contentDownload.open(detail.downloadGroups ?? []) : handleAction(p)" />
      </template>

      <ContentRatingGate v-if="isRatingRestricted" />

      <template v-else-if="loaded && !isRatingRestricted">
        <ContentDetailHeader
          test-id-prefix="literature-detail"
          :type="detail.type"
          :title="detail.title"
          :facts="detail.facts"
          :published-at="detail.publishedAt"
          :views="detail.views"
          :likes="actionCount('like') ?? detail.likes"
          :summary="detail.summary"
        >
          <template #meta>
            <span class="inline-flex items-center gap-1"><UIcon name="i-lucide-file-text" class="size-4" />{{ t('literature.detail.words', { count: formattedWords }) }}</span>
            <span class="inline-flex items-center gap-1"><UIcon name="i-lucide-clock" class="size-4" />{{ t('literature.detail.minutes', { count: detail.readingMinutes }) }}</span>
            <template v-if="firstChapterPath">
              <span data-testid="literature-detail-chapter-count" class="inline-flex items-center gap-1"><UIcon name="i-lucide-list" class="size-4" />{{ t('literature.detail.chapterCount', { count: detail.chapters.length }) }}</span>
              <span v-if="detail.latestChapterAt">{{ t('literature.detail.latestChapter', { date: detail.latestChapterAt }) }}</span>
            </template>
          </template>
        </ContentDetailHeader>
        <ContentCoverBanner v-if="showCover" data-testid="literature-detail-cover" :url="detail.coverUrl" :alt="detail.title" :width="detail.coverWidth" :height="detail.coverHeight" />
        <AuthorCompactBar v-if="hasAuthor" :author="detail.author" i18n-prefix="literature.detail" :follow-busy="followBusy" :is-self="isAuthorSelf" @follow-toggle="handleFollowToggle" @direct-message="handleDirectMessage" @compose-article="handleComposeArticle" @view-user-center="handleViewUserCenter" @view-author="handleViewAuthor" />
        <!-- 正文与视频、音乐的简介同一种白色区块，标签同样放在区块末尾 -->
        <article data-testid="literature-reading-surface" class="space-y-8 rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white px-5 py-7 sm:px-9 sm:py-10 xl:px-12 dark:border-slate-800 dark:bg-slate-900">
          <section v-if="hasIntro" data-testid="literature-intro">
            <h2 class="mb-4 text-lg font-semibold">{{ t('literature.detail.intro') }}</h2>
            <ArticleRichText :html="detail.bodyHtml" variant="reading" />
          </section>
          <section v-if="detail.inlineChapter" data-testid="literature-inline-chapter">
            <h2 v-if="inlineChapterTitle" class="mb-6 text-center text-xl font-bold">{{ inlineChapterTitle }}</h2>
            <ArticleRichText :html="detail.inlineChapter.bodyHtml" variant="reading">
              <template #empty>{{ t('literature.detail.emptyBody') }}</template>
            </ArticleRichText>
          </section>
          <section v-else data-testid="literature-toc-section">
            <!-- 共几章、最近更新已在标题下，这里不再写一遍 -->
            <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 class="text-lg font-semibold">{{ t('literature.detail.toc') }}</h2>
              <NuxtLink v-if="firstChapterPath" data-testid="literature-start-reading" :to="firstChapterPath" class="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--md-sys-color-primary)] px-5 text-sm font-semibold text-[var(--md-sys-color-on-primary)]">
                <UIcon name="i-lucide-book-open-text" class="size-4" />
                {{ t('literature.detail.startReading') }}
              </NuxtLink>
            </div>
            <LiteratureTableOfContents v-if="detail.chapters.length" :article-id="detail.id" :chapters="detail.chapters" />
            <p v-else class="text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('literature.detail.noChapters') }}</p>
          </section>
          <ContentTagList v-if="detail.tags.length" data-testid="literature-detail-tags" :tags="detail.tags" />
        </article>
      </template>

      <div v-else-if="!isRatingRestricted" data-testid="literature-detail-skeleton" class="space-y-5" aria-hidden="true">
        <ContentDetailHeader loading test-id-prefix="literature-detail" :type="detail.type" />
        <div class="space-y-3 rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white px-5 py-7 sm:px-9 sm:py-10 xl:px-12 dark:border-slate-800 dark:bg-slate-900"><div v-for="line in 8" :key="line" class="h-4 animate-pulse rounded bg-slate-200 dark:bg-slate-800" :class="line % 3 === 0 ? 'w-4/5' : 'w-full'" /></div>
      </div>

      <CommentPanel v-if="!isRatingRestricted" reportable mentionable multiline :comments="detail.comments" i18n-prefix="literature.detail" :total-count="commentTotalCount" :submitting="commentSubmitting" :has-more="commentHasMore" :loading-more="commentLoadingMore" :liking-ids="commentLikingIds" :target-comment-id="targetCommentId" :loading="showSkeleton || commentsPending" :allow-creation="siteSettings.settings.value.content.allowComments" :sort="commentSort" @comment-submit="submitComment" @comment-like="toggleCommentLike" @load-more="loadMoreComments" @sort-change="handleCommentSortChange" @view-user="handleViewUser" @comment-report="({ commentId }) => report.open({ targetType: 'COMMENT', targetId: commentId })" />

      <template v-if="!isRatingRestricted" #sidebar>
        <AuthorProfileCard v-if="hasAuthor || showSkeleton" :author="detail.author" i18n-prefix="literature.detail" :follow-busy="followBusy" :is-self="isAuthorSelf" :loading="showSkeleton" @follow-toggle="handleFollowToggle" @direct-message="handleDirectMessage" @compose-article="handleComposeArticle" @view-user-center="handleViewUserCenter" @view-author="handleViewAuthor" />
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
      @download="contentDownload.download"
      @close="contentDownload.close"
    />
  </div>
</template>
