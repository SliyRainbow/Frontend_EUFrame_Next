<script setup lang="ts">
import { computed, onMounted, onServerPrefetch, ref, watch } from 'vue'
import { createError, useAsyncData, useI18n, useRequestFetch, useRoute, useRuntimeConfig } from '#imports'
import { useGalleryDetail } from '../../composables/content/useGalleryDetail'
import { useArticleActions } from '../../composables/content/useArticleActions'
import { useArticleComments } from '../../composables/content/useArticleComments'
import { useContentAuthorActions } from '../../composables/content/useContentAuthorActions'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useAuthNavigation } from '../../composables/auth/useAuthNavigation'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { useSeo } from '../../composables/ui/useSeo'
import { safeImageUrl } from '../../composables/ui/useSafeUrl'
import { resolveArticleDetailRoute } from '../../features/content/presentation/article-detail-route'
import { richTextToPlainText } from '../../features/content/presentation/rich-text-sanitizer'
import type { GalleryDetailDTO } from '../../features/content/model/gallery-detail'
import { isArticleNotFoundError, isArticleRatingRestrictedError, ratingRestrictedErrorPayload, type ArticleDetailFetcher, type FetchArticleDetailOptions } from '../../features/content/api/article-detail'
import { fetchContentArticle } from '../../features/content/api/content-article'
import { mapContentArticleToGalleryDetail } from '../../features/content/presentation/content-gallery-detail'
import {
  fetchArticleActionStatus,
  fetchArticleComments,
  setArticleCollected,
  setArticleLike
} from '../../features/content/api/article-actions'
import ContentDetailLayout from '../../components/content/detail/ContentDetailLayout.vue'
import ContentRatingGate from '../../components/content/detail/ContentRatingGate.vue'
import GalleryDetailHeader from '../../components/content/detail/GalleryDetailHeader.vue'
import GalleryImageCollection from '../../components/content/detail/GalleryImageCollection.vue'
import ArticleRichText from '../../components/content/detail/ArticleRichText.vue'
import ArticleActionRail from '../../components/content/common/ArticleActionRail.vue'
import AuthorCompactBar from '../../components/content/detail/AuthorCompactBar.vue'
import AuthorProfileCard from '../../components/content/detail/AuthorProfileCard.vue'
import CommentPanel from '../../components/content/detail/CommentPanel.vue'
import ReportDialog from '../../components/common/ReportDialog.vue'
import { useReportDialog } from '../../composables/moderation/useReportDialog'
import { useContentDownload } from '../../composables/content/useContentDownload'
import ContentDownloadDialog from '../../components/content/detail/ContentDownloadDialog.vue'

const { t } = useI18n()
const route = useRoute()
const config = useRuntimeConfig()
const { isAuthenticated } = useAuthSession()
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

async function fetchPageBase(articleId: string, options: FetchArticleDetailOptions = {}): Promise<GalleryDetailDTO> {
  return mapContentArticleToGalleryDetail(await fetchContentArticle(articleId, {
    baseURL: options.apiBase,
    signal: options.signal,
    fetcher: options.fetcher as never
  }))
}

const { data: initialDetail, error: initialError, refresh: refreshInitialDetail } = useAsyncData(
  computed(() => `gallery-detail:${id.value}`),
  async (_nuxtApp, context) => {
    try {
      return await fetchPageBase(id.value, { apiBase: apiBase.value, fetcher: requestFetch, signal: context.signal })
    } catch (error) {
      if (isArticleNotFoundError(error)) throw createError({ statusCode: 404, message: t('gallery.detail.notFound') })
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
const { detail, loaded, commentsPending, recommendationsPending, error: clientError, load, loadDeferred } = useGalleryDetail(id, {
  apiBase: apiBase.value,
  initialDetail,
  fetcher: fetchPageBase,
  commentsFetcher,
  autoLoadOnIdChange: false
})

if (import.meta.server) {
  onServerPrefetch(async () => {
    if (!initialDetail.value && !initialError.value) await refreshInitialDetail()
    if (isArticleNotFoundError(initialError.value)) throw createError({ statusCode: 404, message: t('gallery.detail.notFound') })
  })
}

const error = computed(() => clientError.value ?? initialError.value)
const isRatingRestricted = computed(() => isArticleRatingRestrictedError(error.value))
const showSkeleton = computed(() => !loaded.value && !error.value)
const hasAuthor = computed(() => Boolean(detail.value.author.id))
const errorMessage = computed(() => error.value instanceof Error ? error.value.message : t('gallery.detail.loadFailed'))
const pageMounted = ref(false)

const actions = computed({ get: () => detail.value.actions, set: value => { detail.value.actions = value } })
const { activeKeys, busyKeys, bumpActionCount, initialize, refresh, handleAction } = useArticleActions({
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
  onSubmitSuccess: () => feedback.success(t('feedback.actions.commentPosted')),
  onError: value => feedback.error(value instanceof Error ? value : t('feedback.actions.commentFailed')),
  onCommentsClosed: () => siteSettings.refresh()
})

const {
  followBusy, isAuthorSelf, handleFollowToggle, handleDirectMessage, handleComposeArticle,
  handleViewUserCenter, handleViewAuthor, handleViewUser
} = useContentAuthorActions(detail, apiBase, 'gallery.detail')

async function retryDetail() {
  if (initialError.value) await refreshInitialDetail()
  else await load()
  if (loaded.value) await loadDeferred()
}

useSeo({
  title: () => detail.value.title || t('pages.gallery.title'),
  description: () => richTextToPlainText(detail.value.summary || detail.value.bodyHtml).slice(0, 155) || t('pages.gallery.description'),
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
</script>

<template>
  <div>
    <ContentDetailLayout
      :focus-mode="isRatingRestricted" page-test-id="gallery-detail-page" main-test-id="gallery-detail-main" sidebar-test-id="gallery-detail-sidebar" sidebar-class="hidden lg:block">
      <template #actions>
        <ArticleActionRail :actions="detail.actions" :show-report="!isAuthorSelf" :active-keys="activeKeys" :busy-keys="busyKeys" :loading="showSkeleton" i18n-namespace="gallery.detail.actions" @action="p => p.key === 'report' ? report.open({ targetType: 'ARTICLE', targetId: id }) : p.key === 'download' ? contentDownload.open(detail.downloadGroups ?? []) : handleAction(p)" />
      </template>

      <ContentRatingGate v-if="isRatingRestricted" />
      <div v-if="error && !isRatingRestricted" data-testid="gallery-detail-error" role="alert" class="rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-error-container)] p-5 text-[var(--md-sys-color-on-error-container)]">
        <p class="font-semibold">{{ errorMessage }}</p>
        <button type="button" class="mt-3 rounded-lg bg-red-600 px-4 py-2 text-sm text-white" @click="retryDetail">{{ t('gallery.detail.retry') }}</button>
      </div>

      <template v-else-if="loaded && !isRatingRestricted">
        <!-- 统一主栏头部：标题 + 核心元数据（对齐全站规范） -->
        <GalleryDetailHeader :detail="detail" />

        <AuthorCompactBar v-if="hasAuthor" :author="detail.author" i18n-prefix="gallery.detail" :follow-busy="followBusy" :is-self="isAuthorSelf" @follow-toggle="handleFollowToggle" @direct-message="handleDirectMessage" @compose-article="handleComposeArticle" @view-user-center="handleViewUserCenter" @view-author="handleViewAuthor" />

        <!-- 图集核心展示舞台 -->
        <GalleryImageCollection :images="detail.images" :layout-style="detail.layoutStyle" :title="detail.title" />

        <!-- 图集作品说明与标签卡片 -->
        <section data-testid="gallery-description-surface" class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 text-base text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          <h2 class="mb-4 text-base font-bold text-slate-900 dark:text-slate-100">{{ t('gallery.detail.descriptionTitle') }}</h2>
          <ArticleRichText v-if="detail.bodyHtml" :html="detail.bodyHtml" variant="reading">
            <template #empty>{{ t('gallery.detail.emptyBody') }}</template>
          </ArticleRichText>
          <p v-else class="text-slate-400 dark:text-slate-500">{{ t('gallery.detail.emptyBody') }}</p>
        
          <div v-if="detail.tags.length" class="mt-5 flex flex-wrap gap-2">
            <span v-for="tag in detail.tags" :key="tag" class="rounded-full bg-slate-50 px-3.5 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {{ tag }}
            </span>
          </div>
        </section>

        <!-- Pixiv 风格：主栏底部的相关画作推荐探索流 (Related Artworks Grid) -->
        <section v-if="detail.recommendations.length || recommendationsPending" data-testid="gallery-related-section" class="space-y-3 pt-2">
          <div class="flex items-center justify-between px-1">
            <div class="flex items-center gap-2">
              <span class="grid size-5 place-items-center rounded bg-blue-50 text-blue-600 dark:bg-blue-950 dark:text-blue-400">
                <UIcon name="i-lucide-sparkles" class="size-3.5" />
              </span>
              <h2 class="text-base font-bold text-slate-900 dark:text-slate-100">相关作品推荐</h2>
            </div>
            <span class="text-xs text-slate-400">More Like This</span>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            <template v-if="recommendationsPending && !detail.recommendations.length">
              <div v-for="n in 4" :key="n" class="aspect-[4/5] animate-pulse rounded-[var(--md-sys-shape-large)] bg-slate-100 dark:bg-slate-800" />
            </template>
            <NuxtLink
              v-for="rec in detail.recommendations"
              :key="`${rec.type}:${rec.id}`"
              :to="resolveArticleDetailRoute(rec.type, rec.id) ?? '#'"
              class="group relative aspect-[4/5] overflow-hidden rounded-[var(--md-sys-shape-large)] bg-slate-100 dark:bg-slate-800 transition-all duration-200 hover:scale-[1.02] hover:shadow-md border border-slate-200/50 dark:border-slate-800"
            >
              <img
                v-if="rec.coverUrl"
                :src="safeImageUrl(rec.coverUrl)"
                :alt="rec.title"
                class="size-full object-cover"
                loading="lazy"
              >
              <div v-else class="grid size-full place-items-center text-slate-400">
                <UIcon name="i-lucide-images" class="size-8 opacity-40" />
              </div>
              <!-- 极简底部悬浮渐变 -->
              <div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-2.5 pt-6 text-white opacity-90 group-hover:opacity-100 transition-opacity">
                <h3 class="line-clamp-1 text-xs font-bold leading-tight">{{ rec.title }}</h3>
                <p class="mt-0.5 truncate text-[10px] text-white/70">{{ rec.subtitle }}</p>
              </div>
            </NuxtLink>
          </div>
        </section>
      </template>

      <!-- 骨架占位 -->
      <div v-else-if="!isRatingRestricted" data-testid="gallery-detail-skeleton" class="space-y-5" aria-hidden="true">
        <div class="space-y-3"><div class="h-7 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" /><div class="flex gap-2"><div class="h-4 w-12 animate-pulse rounded bg-slate-200 dark:bg-slate-800" /><div class="h-4 w-20 animate-pulse rounded bg-slate-200 dark:bg-slate-800" /></div></div>
        <div class="columns-2 gap-3.5 rounded-[var(--md-sys-shape-extra-large)] bg-white p-4 dark:bg-slate-900 sm:columns-3"><div v-for="image in 8" :key="image" class="mb-3 animate-pulse break-inside-avoid rounded-[var(--md-sys-shape-large)] bg-slate-100 dark:bg-slate-800" :class="image % 3 === 0 ? 'aspect-square' : 'aspect-[4/5]'" /></div>
      </div>

      <!-- 评论区 -->
      <CommentPanel v-if="!error && !isRatingRestricted" reportable mentionable multiline :comments="detail.comments" i18n-prefix="gallery.detail" :total-count="commentTotalCount" :submitting="commentSubmitting" :has-more="commentHasMore" :loading-more="commentLoadingMore" :liking-ids="commentLikingIds" :target-comment-id="targetCommentId" :loading="showSkeleton || commentsPending" :allow-creation="siteSettings.settings.value.content.allowComments" :sort="commentSort" @comment-submit="submitComment" @comment-like="toggleCommentLike" @load-more="loadMoreComments" @sort-change="handleCommentSortChange" @view-user="handleViewUser" @comment-report="({ commentId }) => report.open({ targetType: 'COMMENT', targetId: commentId })" />

      <template v-if="!isRatingRestricted" #sidebar>
        <!-- 作者信息卡片 -->
        <AuthorProfileCard v-if="hasAuthor || showSkeleton" :author="detail.author" i18n-prefix="gallery.detail" :follow-busy="followBusy" :is-self="isAuthorSelf" :loading="showSkeleton" @follow-toggle="handleFollowToggle" @direct-message="handleDirectMessage" @compose-article="handleComposeArticle" @view-user-center="handleViewUserCenter" @view-author="handleViewAuthor" />

        <!-- 侧边栏：图集与资源认证信息 -->
        <section v-if="loaded" class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          <h2 class="mb-3 text-base font-bold text-slate-900 dark:text-slate-100">{{ t('gallery.detail.infoTitle') }}</h2>
          <div class="rounded-lg bg-emerald-50 px-3.5 py-2.5 font-semibold text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300">
            {{ t('video.detail.resourceBanner') || '公开资源 · 安全分发' }}
          </div>
          <dl class="mt-4 space-y-2.5 text-xs">
            <div class="flex justify-between gap-4">
              <dt class="text-slate-400 dark:text-slate-500">{{ t('gallery.detail.layout') }}</dt>
              <dd class="font-semibold text-slate-700 dark:text-slate-200">{{ t(`gallery.detail.layouts.${detail.layoutStyle}`) }}</dd>
            </div>
            <div v-if="detail.updatedAt" class="flex justify-between gap-4 border-t border-slate-100 pt-2.5 dark:border-slate-800">
              <dt class="text-slate-400 dark:text-slate-500">最后更新</dt>
              <dd class="font-medium text-slate-600 dark:text-slate-300">{{ detail.updatedAt }}</dd>
            </div>
          </dl>
        </section>

        <!-- 侧边栏：极简 2 列画廊精选九宫格 (纯粹看图，告别视频类单行列表) -->
        <section v-if="detail.recommendations.length || recommendationsPending" class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-3">
          <h2 class="text-sm font-bold text-slate-900 dark:text-slate-100">画廊精选</h2>
          <div class="grid grid-cols-2 gap-2.5">
            <template v-if="recommendationsPending && !detail.recommendations.length">
              <div v-for="n in 4" :key="n" class="aspect-[4/5] animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            </template>
            <NuxtLink
              v-for="rec in detail.recommendations.slice(0, 4)"
              :key="`${rec.type}:${rec.id}`"
              :to="resolveArticleDetailRoute(rec.type, rec.id) ?? '#'"
              class="group relative aspect-[4/5] overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800 transition hover:scale-[1.03] border border-slate-200/50 dark:border-slate-800 shadow-2xs"
            >
              <img
                v-if="rec.coverUrl"
                :src="safeImageUrl(rec.coverUrl)"
                :alt="rec.title"
                class="size-full object-cover"
                loading="lazy"
              >
              <div v-else class="grid size-full place-items-center text-slate-400">
                <UIcon name="i-lucide-images" class="size-6 opacity-40" />
              </div>
              <div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-1.5 pt-4 text-white">
                <p class="line-clamp-1 text-[11px] font-bold leading-tight">{{ rec.title }}</p>
              </div>
            </NuxtLink>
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
