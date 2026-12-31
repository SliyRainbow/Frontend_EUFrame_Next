<script setup lang="ts">
import LoadErrorState from '../../../../components/ui/LoadErrorState.vue'
/**
 * 小说的单章阅读页：轻简开放式版心、阅读排版偏好、上一章 / 下一章、目录与章末折叠作品评论。
 *
 * 目录交互严格归属内容层，不遮盖全站顶栏与侧栏：
 * - 桌面与平板（>= 640px）：从顶栏「目录」按钮正下方展开双列浮层卡片；
 * - 窄屏手机（< 640px）：从内容区底部上滑出半屏 Bottom Sheet。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createError, navigateTo, useAsyncData, useI18n, useRequestFetch, useRoute, useRouter, useRuntimeConfig } from '#imports'
import RichTextContent from '../../../../components/shared/RichTextContent.vue'
import CommentPanel from '../../../../components/content/detail/CommentPanel.vue'
import ContentRatingGate from '../../../../components/content/detail/ContentRatingGate.vue'
import LiteratureReaderSettings from '../../../../components/content/detail/LiteratureReaderSettings.vue'
import LiteratureTableOfContents from '../../../../components/content/detail/LiteratureTableOfContents.vue'
import ReportDialog from '../../../../components/moderation/ReportDialog.vue'
import IconButton from '../../../../components/ui/IconButton.vue'
import { useAuthDialog } from '../../../../composables/auth/useAuthDialog'
import { useAuthSession } from '../../../../composables/auth/useAuthSession'
import { useArticleComments } from '../../../../composables/content/useArticleComments'
import {
  useLiteratureReaderPreferences,
  useLiteratureReadingProgress
} from '../../../../composables/content/useLiteratureReaderPreferences'
import { useReportDialog } from '../../../../composables/moderation/useReportDialog'
import { useSiteSettings } from '../../../../composables/system/useSiteSettings'
import { useFeedback } from '../../../../composables/ui/useFeedback'
import { useRequestScope } from '../../../../composables/ui/useRequestScope'
import { useSeo } from '../../../../composables/ui/useSeo'
import { useReducedMotion } from '../../../../composables/ui/useReducedMotion'
import { useViewportPinnedBar } from '../../../../composables/ui/useViewportPinnedBar'
import { useScrollPaddingOffset } from '../../../../composables/ui/useScrollPadding'
import { useViewHistoryRecording } from '../../../../composables/recommendation/useViewHistoryRecording'
import { fetchArticleComments } from '../../../../features/content/api/articleActions'
import {
  isArticleNotFoundError,
  isArticleRatingRestrictedError,
  ratingRestrictedErrorPayload,
  type ArticleCommentView,
  type ArticleDetailFetcher
} from '../../../../features/content/api/articleDetail'
import { fetchContentArticle } from '../../../../features/content/api/article'
import { fetchReadableLiteratureChapter } from '../../../../features/content/api/literatureChapters'
import {
  computeScrollRatio,
  computeScrollTopFromRatio
} from '../../../../features/content/model/literatureReaderPreferences'
import { mapContentArticleToLiteratureDetail } from '../../../../features/content/presentation/literatureDetail'
import { formatContentDate } from '../../../../features/content/presentation/detailPresentation'
import { richTextToPlainText } from '../../../../features/content/presentation/richTextSanitizer'
import { isValidId, routeParamId } from '../../../../utils/id'
import { UI_TRANSITION_MS } from '../../../../utils/uiMotion'

const { t, locale } = useI18n()
const { isAuthenticated, currentUser, sessionKey } = useAuthSession()
const { openAuthDialog } = useAuthDialog()
const feedback = useFeedback()
const siteSettings = useSiteSettings()
const report = useReportDialog()
const route = useRoute()
const router = useRouter()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
const requestFetch = import.meta.server ? useRequestFetch() as ArticleDetailFetcher : undefined
const articleId = computed(() => routeParamId(route.params.id))
const chapterId = computed(() => routeParamId(route.params.chapterId))
const workPath = computed(() => `/literature/${articleId.value}`)

const {
  preferences,
  isDefault: isDefaultPreferences,
  typographyVars,
  updatePreferences,
  resetPreferences
} = useLiteratureReaderPreferences()
const { loadProgress, saveProgress, flushProgress } = useLiteratureReadingProgress()

const tocOpen = ref(false)
const tocReversed = ref(false)
const settingsOpen = ref(false)
const tocToggle = ref<HTMLButtonElement | null>(null)
const tocPanel = ref<HTMLElement | null>(null)
const tocBody = ref<HTMLElement | null>(null)
const settingsToggle = ref<HTMLButtonElement | null>(null)
const settingsLayer = ref<HTMLElement | null>(null)
const readerRoot = ref<HTMLElement | null>(null)
const chapterToolbarRef = ref<HTMLElement | null>(null)
const chapterToolbarSpacerRef = ref<HTMLElement | null>(null)
const isScrolled = ref(false)
const reducedMotion = useReducedMotion()

const {
  isPinned: toolbarPinned,
  pinnedStyle: toolbarPinnedStyle,
  spacerStyle: toolbarSpacerStyle
} = useViewportPinnedBar(chapterToolbarRef, chapterToolbarSpacerRef, {
  fullBleed: false,
  pinAtRest: false
})
useScrollPaddingOffset(chapterToolbarRef)

function toggleToc() {
  const next = !tocOpen.value
  if (next) settingsOpen.value = false
  tocOpen.value = next
}

function closeToc() {
  if (!tocOpen.value) return
  tocOpen.value = false
  tocToggle.value?.focus({ preventScroll: true })
}

function toggleSettings() {
  const next = !settingsOpen.value
  if (next) tocOpen.value = false
  settingsOpen.value = next
}

function closeSettings() {
  if (!settingsOpen.value) return
  settingsOpen.value = false
  settingsToggle.value?.focus({ preventScroll: true })
}

function selectChapter(id: string) {
  if (id === chapterId.value) closeToc()
  else tocOpen.value = false
}

watch(tocOpen, (open, _previous, onCleanup) => {
  if (!open || typeof document === 'undefined') return
  const dismissOutside = (event: PointerEvent) => {
    const target = event.target
    if (target instanceof Node && !tocPanel.value?.contains(target) && !tocToggle.value?.contains(target)) {
      tocOpen.value = false
    }
  }
  document.addEventListener('pointerdown', dismissOutside, true)
  onCleanup(() => document.removeEventListener('pointerdown', dismissOutside, true))
})

watch(settingsOpen, (open, _previous, onCleanup) => {
  if (!open || typeof document === 'undefined') return
  const dismissOutside = (event: PointerEvent) => {
    const target = event.target
    if (target instanceof Node && !settingsLayer.value?.contains(target) && !settingsToggle.value?.contains(target)) {
      settingsOpen.value = false
    }
  }
  document.addEventListener('pointerdown', dismissOutside, true)
  onCleanup(() => document.removeEventListener('pointerdown', dismissOutside, true))
})

// 只滚动目录列表，避免定位当前章节时把正文的阅读位置也带走。
function revealCurrentChapter() {
  const body = tocBody.value
  const current = body?.querySelector<HTMLElement>('[aria-current="page"]')
  if (!body || !current || !body.clientHeight) return
  const offset = current.getBoundingClientRect().top - body.getBoundingClientRect().top
  if (offset < 0 || offset + current.offsetHeight > body.clientHeight) {
    body.scrollTop += offset - (body.clientHeight - current.offsetHeight) / 2
  }
}
watch([tocOpen, tocBody, chapterId, tocReversed], async () => {
  await nextTick()
  revealCurrentChapter()
}, { flush: 'post' })
watch(tocBody, (body, _previous, onCleanup) => {
  if (!body || typeof ResizeObserver === 'undefined') return
  const observer = new ResizeObserver(revealCurrentChapter)
  observer.observe(body)
  onCleanup(() => observer.disconnect())
})

function resolveScrollContainer(): HTMLElement | null {
  return readerRoot.value?.closest<HTMLElement>('[data-testid="app-content"]') ?? null
}

function readScrollMetrics(): { scrollTop: number, scrollHeight: number, clientHeight: number } {
  const scroller = resolveScrollContainer()
  if (scroller) {
    return {
      scrollTop: scroller.scrollTop,
      scrollHeight: scroller.scrollHeight,
      clientHeight: scroller.clientHeight
    }
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { scrollTop: 0, scrollHeight: 0, clientHeight: 0 }
  }
  const doc = document.documentElement
  return {
    scrollTop: window.scrollY ?? doc.scrollTop ?? 0,
    scrollHeight: doc.scrollHeight ?? 0,
    clientHeight: window.innerHeight || doc.clientHeight || 0
  }
}

function readCurrentScrollRatio(): number {
  const { scrollTop, scrollHeight, clientHeight } = readScrollMetrics()
  return computeScrollRatio(scrollTop, scrollHeight, clientHeight)
}

function applyScrollTop(top: number) {
  const scroller = resolveScrollContainer()
  if (scroller) {
    scroller.scrollTop = top
  } else if (typeof window !== 'undefined') {
    window.scrollTo({ top, behavior: 'auto' })
  }
  isScrolled.value = top > 6
}

function applyScrollRatio(ratio: number) {
  const { scrollHeight, clientHeight } = readScrollMetrics()
  applyScrollTop(computeScrollTopFromRatio(ratio, scrollHeight, clientHeight))
}

let restoringScroll = false
let restoreGeneration = 0
let restoreFrameId: number | null = null
let scrollFrameId: number | null = null
let unmounted = false

function cancelPendingRestoreFrame() {
  if (restoreFrameId !== null && typeof cancelAnimationFrame !== 'undefined') {
    cancelAnimationFrame(restoreFrameId)
    restoreFrameId = null
  }
}

function cancelPendingScrollFrame() {
  if (scrollFrameId !== null && typeof cancelAnimationFrame !== 'undefined') {
    cancelAnimationFrame(scrollFrameId)
    scrollFrameId = null
  }
}

function flushCurrentReadingProgress() {
  cancelPendingScrollFrame()
  if (import.meta.server || !ready.value || restoringScroll) {
    flushProgress()
    return
  }
  saveProgress(articleId.value, ready.value.chapter.id, {
    scrollRatio: readCurrentScrollRatio(),
    immediate: true
  })
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  if (target instanceof HTMLElement && target.isContentEditable) return true
  return Boolean(target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]'))
}

function hasOpenModalDialog(): boolean {
  if (typeof document === 'undefined') return false
  return Boolean(document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]'))
}

let cleanupScrollListener: (() => void) | null = null
onMounted(() => {
  if (typeof window === 'undefined') return
  const scroller = resolveScrollContainer()
  const processScroll = () => {
    scrollFrameId = null
    if (unmounted) return
    const { scrollTop, scrollHeight, clientHeight } = readScrollMetrics()
    isScrolled.value = scrollTop > 6
    if (!ready.value || restoringScroll) return
    cancelPendingRestoreFrame()
    saveProgress(articleId.value, ready.value.chapter.id, {
      scrollRatio: computeScrollRatio(scrollTop, scrollHeight, clientHeight)
    })
  }
  const onScroll = () => {
    if (ready.value && !restoringScroll) {
      cancelPendingRestoreFrame()
    }
    if (typeof requestAnimationFrame === 'undefined') {
      processScroll()
      return
    }
    if (scrollFrameId !== null) return
    scrollFrameId = requestAnimationFrame(processScroll)
  }
  const onPageHide = () => {
    flushCurrentReadingProgress()
  }
  const onVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      flushCurrentReadingProgress()
    }
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    if (!ready.value || event.defaultPrevented || event.isComposing) return
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    if (tocOpen.value || settingsOpen.value) return
    if (isEditableTarget(event.target) || isEditableTarget(typeof document !== 'undefined' ? document.activeElement : null)) return
    if (hasOpenModalDialog()) return
    const targetPath = event.key === 'ArrowLeft' ? previousPath.value : nextPath.value
    if (!targetPath) return
    event.preventDefault()
    void navigateTo(targetPath)
  }
  const target = scroller ?? window
  target.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('pagehide', onPageHide)
  window.addEventListener('keydown', onKeyDown)
  document.addEventListener('visibilitychange', onVisibilityChange)
  cleanupScrollListener = () => {
    cancelPendingScrollFrame()
    target.removeEventListener('scroll', onScroll)
    window.removeEventListener('pagehide', onPageHide)
    window.removeEventListener('keydown', onKeyDown)
    document.removeEventListener('visibilitychange', onVisibilityChange)
  }
  isScrolled.value = readScrollMetrics().scrollTop > 6
})
onBeforeUnmount(() => {
  unmounted = true
  cancelPendingRestoreFrame()
  cancelPendingScrollFrame()
  flushCurrentReadingProgress()
  cleanupScrollListener?.()
})

function notFoundError() {
  return createError({ statusCode: 404, message: t('literature.reader.notFound') })
}

/** 不存在与分级受限转成能随 SSR 载荷带到客户端的错误，页面据此分别处理 */
function readerError(caught: unknown): unknown {
  if (isArticleNotFoundError(caught)) return notFoundError()
  if (isArticleRatingRestrictedError(caught)) return createError(ratingRestrictedErrorPayload(t('ratingGate.title')))
  return caught
}

async function loadWork(id: string) {
  if (!isValidId(id)) throw notFoundError()
  try {
    const work = mapContentArticleToLiteratureDetail(await fetchContentArticle(id, { baseURL: apiBase, fetcher: requestFetch }), locale.value)
    return {
      id: work.id,
      title: work.title,
      coverUrl: work.coverUrl,
      chapters: work.chapters,
      authorId: work.author.id,
      commentCount: work.commentCount
    }
  } catch (caught) {
    throw readerError(caught)
  }
}

async function loadChapter(id: string, chapter: string) {
  if (!isValidId(id) || !isValidId(chapter)) throw notFoundError()
  try {
    const readable = await fetchReadableLiteratureChapter(id, chapter, { apiBase, fetcher: requestFetch })
    return { ...readable, publishedAt: formatContentDate(readable.publishedAt) }
  } catch (caught) {
    throw readerError(caught)
  }
}

const [
  { data: work, error: workError, pending: workPending, refresh: refreshWork },
  { data: chapter, error: chapterError, pending: chapterPending, refresh: refreshChapter }
] = await Promise.all([
  useAsyncData(
    () => `literature-reader-work:${articleId.value}:${sessionKey.value}`,
    () => loadWork(articleId.value),
    { getCachedData: (key, nuxtApp, context) => context.cause === 'refresh:manual' ? undefined : nuxtApp.payload.data[key] ?? nuxtApp.static.data[key] }
  ),
  useAsyncData(
    () => `literature-reader-chapter:${articleId.value}:${chapterId.value}:${sessionKey.value}`,
    () => loadChapter(articleId.value, chapterId.value)
  )
])

const error = computed(() => chapterError.value ?? workError.value)
const notFound = computed(() => isArticleNotFoundError(error.value))
const isRatingRestricted = computed(() => isArticleRatingRestrictedError(error.value))
if (import.meta.server && notFound.value) throw notFoundError()

const ready = computed(() => work.value && chapter.value && !error.value ? { work: work.value, chapter: chapter.value } : null)
/** 目录里的第几章；目录只列已发布章节，与章节本身的 position（含草稿）不是一回事 */
const chapterNumber = computed(() => ready.value ? ready.value.work.chapters.findIndex(item => item.id === ready.value!.chapter.id) + 1 : 0)
const formattedWords = computed(() => new Intl.NumberFormat(locale.value).format(ready.value?.chapter.wordCount ?? 0))
const previousPath = computed(() => ready.value?.chapter.previousChapterId ? `${workPath.value}/chapters/${ready.value.chapter.previousChapterId}` : '')
const nextPath = computed(() => ready.value?.chapter.nextChapterId ? `${workPath.value}/chapters/${ready.value.chapter.nextChapterId}` : '')
const previousChapterTitle = computed(() => {
  const prevId = ready.value?.chapter.previousChapterId
  return prevId ? ready.value?.work.chapters.find(item => item.id === prevId)?.title ?? '' : ''
})
const nextChapterTitle = computed(() => {
  const nextId = ready.value?.chapter.nextChapterId
  return nextId ? ready.value?.work.chapters.find(item => item.id === nextId)?.title ?? '' : ''
})

const commentsOpen = ref(false)
const commentList = ref<ArticleCommentView[]>([])
const comments = computed({
  get: () => commentList.value,
  set: (value) => { commentList.value = value }
})
const commentCursor = ref<string | null>(null)
const commentHasMore = ref(true)
const commentsPending = ref(false)
const commentsLoaded = ref(false)
const commentsError = ref<unknown>(null)
const commentCountDelta = ref(0)
const commentIdentity = computed(() => JSON.stringify([articleId.value, sessionKey.value]))
const commentLoadScope = useRequestScope(commentIdentity)

const isAuthorSelf = computed(() => {
  const authorId = ready.value?.work.authorId
  return Boolean(currentUser.value && authorId && String(currentUser.value.id) === authorId)
})
const workCommentCount = computed(() => Math.max(0, (ready.value?.work.commentCount ?? 0) + commentCountDelta.value))
const formattedCommentCount = computed(() => new Intl.NumberFormat(locale.value).format(workCommentCount.value))

const {
  submitting: commentSubmitting,
  loadingMore: commentLoadingMore,
  likingIds: commentLikingIds,
  expandingIds: commentExpandingIds,
  pinningIds: commentPinningIds,
  editingIds: commentEditingIds,
  expandChildren: expandCommentChildren,
  totalCount: commentTotalCount,
  sort: commentSort,
  submit: submitComment,
  loadMore: loadMoreComments,
  changeSort: handleCommentSortChange,
  toggleLike: toggleCommentLike,
  removeComment: deleteComment,
  editComment: handleCommentEdit,
  togglePin: handleCommentPin
} = useArticleComments({
  articleId: () => ready.value?.work.id ?? articleId.value,
  comments,
  cursor: commentCursor,
  hasMore: commentHasMore,
  apiBase,
  isAuthenticated,
  allowCreation: () => siteSettings.settings.value.content.allowComments,
  count: workCommentCount,
  onLoginRequired: () => { void openAuthDialog('login') },
  onCountChange: (delta) => { commentCountDelta.value += delta },
  onSubmitSuccess: ({ pending }) => {
    feedback.success(t(pending ? 'feedback.actions.commentPendingReview' : 'feedback.actions.commentPosted'))
  },
  onError: value => feedback.error(value instanceof Error ? value : t('feedback.actions.commentFailed')),
  onCommentsClosed: () => siteSettings.refresh()
})

watch(commentIdentity, () => {
  commentLoadScope.invalidate()
  commentsOpen.value = false
  commentList.value = []
  commentsLoaded.value = false
  commentsPending.value = false
  commentsError.value = null
  commentCountDelta.value = 0
}, { flush: 'sync' })

async function loadComments() {
  const id = ready.value?.work.id ?? articleId.value
  if (!id || commentsPending.value) return
  const request = commentLoadScope.begin(true)
  commentsPending.value = true
  commentsError.value = null
  try {
    const page = await fetchArticleComments(id, {
      apiBase,
      size: 20,
      sort: commentSort.value,
      signal: request.signal
    })
    if (!request.current()) return
    commentList.value = page.items
    commentCursor.value = page.nextCursor
    commentHasMore.value = page.hasMore
    commentsLoaded.value = true
  } catch (caught) {
    if (request.current()) commentsError.value = caught
  } finally {
    if (request.current()) commentsPending.value = false
    request.finish()
  }
}

async function toggleComments() {
  const savedScrollTop = readScrollMetrics().scrollTop
  const next = !commentsOpen.value
  commentsOpen.value = next
  if (next && !commentsLoaded.value && !commentsPending.value) {
    void loadComments()
  }
  const previousRestoring = restoringScroll
  restoringScroll = true
  try {
    await nextTick()
    if (unmounted) return
    const { scrollTop, scrollHeight, clientHeight } = readScrollMetrics()
    const maxScroll = Math.max(0, scrollHeight - clientHeight)
    const targetScrollTop = maxScroll > 0 ? Math.min(savedScrollTop, maxScroll) : savedScrollTop
    if (scrollTop !== targetScrollTop) {
      applyScrollTop(targetScrollTop)
    }
  } finally {
    restoringScroll = previousRestoring
  }
}

function handleViewUser(userId: string | number) {
  if (userId) void router.push(`/user/${userId}`)
}

useViewHistoryRecording(() => ready.value ? articleId.value : null)

watch(
  () => ready.value ? [articleId.value, ready.value.chapter.id, currentUser.value?.id ?? null] as const : null,
  async (current, previous) => {
    if (!current || import.meta.server) return
    const [nextArticleId, nextChapterId] = current
    const isChapterSwitch = Boolean(previous && (previous[0] !== nextArticleId || previous[1] !== nextChapterId))
    if (isChapterSwitch) {
      flushProgress()
    }

    const generation = ++restoreGeneration
    cancelPendingRestoreFrame()
    cancelPendingScrollFrame()
    restoringScroll = true

    try {
      const existing = await loadProgress(nextArticleId)
      if (unmounted || generation !== restoreGeneration) return

      if (existing && existing.chapterId === nextChapterId) {
        await nextTick()
        if (unmounted || generation !== restoreGeneration) return

        if (existing.scrollRatio > 0) {
          applyScrollRatio(existing.scrollRatio)
          if (typeof requestAnimationFrame !== 'undefined') {
            restoreFrameId = requestAnimationFrame(() => {
              restoreFrameId = null
              if (unmounted || generation !== restoreGeneration) return
              restoringScroll = true
              try {
                applyScrollRatio(existing.scrollRatio)
              } finally {
                restoringScroll = false
              }
            })
          }
        } else {
          applyScrollTop(0)
          saveProgress(nextArticleId, nextChapterId, { scrollRatio: 0, immediate: true })
        }
      } else {
        await nextTick()
        if (unmounted || generation !== restoreGeneration) return
        applyScrollTop(0)
        saveProgress(nextArticleId, nextChapterId, { scrollRatio: 0, immediate: true })
      }
    } finally {
      if (generation === restoreGeneration) {
        restoringScroll = false
      }
    }
  },
  { immediate: true }
)

watch(chapterId, () => {
  tocOpen.value = false
  settingsOpen.value = false
  commentsOpen.value = false
})

useSeo({
  title: () => ready.value ? `${ready.value.chapter.title} - ${ready.value.work.title}` : t('pages.literature.title'),
  description: () => richTextToPlainText(ready.value?.chapter.bodyHtml).slice(0, 155) || t('pages.literature.description'),
  image: () => ready.value?.work.coverUrl || null,
  ogType: 'article'
})

function retry() {
  void Promise.all([workError.value ? refreshWork() : null, chapterError.value ? refreshChapter() : null])
}
</script>

<template>
  <div
    ref="readerRoot"
    data-testid="literature-chapter-page"
    :data-reader-theme="preferences.theme"
    :style="typographyVars"
    class="literature-chapter-reader mx-auto w-full max-w-[78rem] pb-28 lg:pb-14"
    :class="{ 'is-toc-open': tocOpen, 'is-scrolled': isScrolled }"
  >
    <ContentRatingGate v-if="isRatingRestricted" />

    <template v-else-if="ready">
      <div
        v-show="toolbarPinned"
        ref="chapterToolbarSpacerRef"
        data-viewport-pinned-spacer="true"
        aria-hidden="true"
        class="pointer-events-none w-full"
        :style="toolbarSpacerStyle"
      />
      <div
        ref="chapterToolbarRef"
        data-testid="literature-chapter-toolbar"
        :data-viewport-pinned="toolbarPinned ? 'true' : undefined"
        :style="toolbarPinnedStyle"
        class="literature-chapter-toolbar sticky -top-4 z-20 mb-2 sm:-top-5"
      >
        <nav :aria-label="t('literature.reader.toolbarLabel')" class="literature-chapter-reader__bar mx-auto flex w-full items-center gap-1.5 py-2 sm:gap-2">
          <NuxtLink
            :to="workPath"
            data-testid="literature-chapter-work-link"
            :title="ready.work.title"
            class="inline-flex h-10 min-w-0 items-center gap-2 rounded-full px-3 text-sm font-medium text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]"
          >
            <UIcon name="i-lucide-arrow-left" class="size-4 shrink-0" />
            <span class="truncate">{{ ready.work.title }}</span>
          </NuxtLink>

          <div class="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              ref="settingsToggle"
              type="button"
              data-testid="literature-chapter-settings-open"
              :aria-label="t('literature.reader.settings.trigger')"
              :title="t('literature.reader.settings.trigger')"
              :aria-expanded="settingsOpen"
              aria-controls="literature-chapter-settings-panel"
              class="relative inline-flex h-10 shrink-0 items-center justify-center overflow-hidden rounded-full px-3 text-sm font-semibold tracking-tight transition-colors"
              :class="settingsOpen
                ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                : 'text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]'"
              @click="toggleSettings"
              @keydown.esc.stop.prevent="closeSettings"
            >
              <span aria-hidden="true">Aa</span>
              <md-ripple />
            </button>

            <button
              ref="tocToggle"
              type="button"
              data-testid="literature-chapter-toc-open"
              :aria-expanded="tocOpen"
              aria-controls="literature-chapter-toc-panel"
              class="ui-action ui-action--tonal"
              @click="toggleToc"
              @keydown.esc.stop.prevent="closeToc"
            >
              {{ t('literature.reader.toc') }}
              <UIcon :name="tocOpen ? 'i-lucide-chevron-up' : 'i-lucide-list'" class="size-4 shrink-0" aria-hidden="true" />
              <md-ripple />
            </button>
          </div>
        </nav>

        <Transition name="reader-popover" :duration="reducedMotion ? UI_TRANSITION_MS.reduced : 160">
          <div
            v-show="settingsOpen"
            ref="settingsLayer"
            :inert="!settingsOpen"
            :aria-hidden="!settingsOpen"
            class="literature-chapter-reader__settings-layer mx-auto w-full"
          >
            <LiteratureReaderSettings
              :preferences="preferences"
              :is-default="isDefaultPreferences"
              @update="updatePreferences"
              @reset="resetPreferences"
              @close="closeSettings"
            />
          </div>
        </Transition>

        <Transition name="reader-toc" :duration="reducedMotion ? UI_TRANSITION_MS.reduced : 220">
          <div v-show="tocOpen" class="literature-chapter-reader__toc-layer mx-auto w-full">
            <div class="literature-chapter-reader__mobile-scrim" aria-hidden="true" />
            <aside
              id="literature-chapter-toc-panel"
              ref="tocPanel"
              data-testid="literature-chapter-toc"
              :inert="!tocOpen"
              :aria-hidden="!tocOpen"
              aria-labelledby="literature-chapter-toc-title"
              class="literature-chapter-reader__toc"
              @keydown.esc.stop.prevent="closeToc"
            >
              <div class="flex justify-center pt-2.5 pb-1 sm:hidden" aria-hidden="true">
                <span class="h-1 w-9 rounded-full bg-[var(--md-sys-color-outline-variant)] opacity-70" />
              </div>

              <header class="flex shrink-0 items-center gap-2 border-b border-[color-mix(in_srgb,var(--md-sys-color-outline-variant)_42%,transparent)] px-4 py-3 sm:px-5 sm:py-3.5">
                <h2 id="literature-chapter-toc-title" class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                  {{ t('literature.reader.toc') }}
                </h2>
                <span class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('literature.detail.chapterCount', { count: ready.work.chapters.length }) }}
                </span>

                <button
                  v-if="ready.work.chapters.length > 1"
                  type="button"
                  data-testid="literature-chapter-toc-order"
                  class="ml-auto inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]"
                  @click="tocReversed = !tocReversed"
                >
                  <UIcon :name="tocReversed ? 'i-lucide-arrow-up-narrow-wide' : 'i-lucide-arrow-down-narrow-wide'" class="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{{ t(tocReversed ? 'literature.reader.sortDesc' : 'literature.reader.sortAsc') }}</span>
                </button>

                <IconButton
                  data-testid="literature-chapter-toc-close"
                  class="sm:hidden"
                  :class="{ 'ml-auto': ready.work.chapters.length <= 1 }"
                  :label="t('literature.reader.closeToc')"
                  icon="i-lucide-x"
                  variant="standard"
                  @click="closeToc"
                />
              </header>

              <nav
                ref="tocBody"
                data-testid="literature-chapter-toc-list"
                :aria-label="t('literature.reader.toc')"
                class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 sm:p-3"
              >
                <LiteratureTableOfContents
                  :article-id="ready.work.id"
                  :chapters="ready.work.chapters"
                  :current-chapter-id="ready.chapter.id"
                  :reversed="tocReversed"
                  :show-word-count="false"
                  @select="selectChapter"
                />
              </nav>
            </aside>
          </div>
        </Transition>
      </div>

      <div class="literature-chapter-reader__main mx-auto w-full min-w-0">
        <article
          data-testid="literature-chapter-surface"
          class="literature-chapter-surface px-1 py-6 sm:px-4 sm:py-9"
        >
          <header class="mb-8 text-center sm:mb-10">
            <h1
              data-testid="literature-chapter-title"
              class="literature-chapter-header__title text-balance text-2xl font-bold leading-snug tracking-tight sm:text-3xl sm:leading-[1.35]"
            >
              {{ ready.chapter.title }}
            </h1>

            <p class="literature-chapter-header__meta mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs">
              <template v-if="chapterNumber">
                <span>{{ t('literature.reader.position', { current: chapterNumber, total: ready.work.chapters.length }) }}</span>
                <span aria-hidden="true">·</span>
              </template>
              <span>{{ t('literature.detail.chapterWords', { count: formattedWords }) }}</span>
              <template v-if="ready.chapter.publishedAt">
                <span aria-hidden="true">·</span>
                <span>{{ ready.chapter.publishedAt }}</span>
              </template>
            </p>
          </header>

          <RichTextContent :html="ready.chapter.bodyHtml" variant="reading" />
        </article>

        <nav
          data-testid="literature-chapter-pager"
          :aria-label="t('literature.reader.pager')"
          class="mt-6 grid grid-cols-1 gap-3 px-1 sm:grid-cols-2 sm:px-4"
        >
          <NuxtLink
            v-if="previousPath"
            :to="previousPath"
            data-testid="literature-chapter-previous"
            class="chapter-pager-card"
          >
            <span class="chapter-pager-card__eyebrow">
              <UIcon name="i-lucide-chevron-left" class="size-4 shrink-0" />
              {{ t('literature.reader.previous') }}
            </span>
            <span v-if="previousChapterTitle" class="chapter-pager-card__title">{{ previousChapterTitle }}</span>
          </NuxtLink>
          <span v-else-if="nextPath" class="hidden sm:block" aria-hidden="true" />

          <NuxtLink
            v-if="nextPath"
            :to="nextPath"
            data-testid="literature-chapter-next"
            class="chapter-pager-card chapter-pager-card--next"
          >
            <span class="chapter-pager-card__eyebrow">
              {{ t('literature.reader.next') }}
              <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0" />
            </span>
            <span v-if="nextChapterTitle" class="chapter-pager-card__title">{{ nextChapterTitle }}</span>
          </NuxtLink>
          <span
            v-else
            data-testid="literature-chapter-end"
            class="chapter-pager-end flex min-h-12 items-center px-2 text-sm"
            :class="previousPath ? 'sm:justify-end' : 'justify-center sm:col-span-2'"
          >
            {{ t('literature.reader.end') }}
          </span>
        </nav>

        <section
          data-testid="literature-chapter-comments-section"
          :aria-label="t('literature.detail.comments.title')"
          class="mt-6 px-1 sm:px-4"
        >
          <button
            type="button"
            data-testid="literature-chapter-comments-toggle"
            :aria-expanded="commentsOpen"
            :aria-controls="commentsOpen ? 'literature-chapter-comments-panel' : undefined"
            class="chapter-comments-toggle"
            @click="toggleComments"
          >
            <span class="inline-flex min-w-0 items-center gap-2">
              <UIcon name="i-lucide-message-square" class="size-4 shrink-0" aria-hidden="true" />
              <span class="font-semibold">{{ t('literature.detail.comments.title') }}</span>
              <span
                data-testid="literature-chapter-comments-count"
                class="chapter-comments-toggle__meta text-xs tabular-nums"
              >
                {{ formattedCommentCount }}
              </span>
            </span>
            <span class="chapter-comments-toggle__meta inline-flex shrink-0 items-center gap-1 text-xs font-medium">
              <span>{{ t(commentsOpen ? 'literature.reader.collapseComments' : 'literature.reader.expandComments') }}</span>
              <UIcon :name="commentsOpen ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'" class="size-4 shrink-0" aria-hidden="true" />
            </span>
          </button>

          <div
            v-if="commentsOpen"
            id="literature-chapter-comments-panel"
            data-testid="literature-chapter-comments-panel"
            class="mt-3"
          >
            <LoadErrorState
              v-if="commentsError"
              compact
              :pending="commentsPending"
              retry-test-id="literature-chapter-comments-retry"
              @retry="loadComments"
            />
            <CommentPanel
              v-else
              deletable
              editable
              :pinnable="isAuthorSelf"
              reportable
              mentionable
              multiline
              :comments="comments"
              i18n-prefix="literature.detail"
              :total-count="commentTotalCount"
              :submitting="commentSubmitting"
              :has-more="commentHasMore"
              :loading-more="commentLoadingMore"
              :liking-ids="commentLikingIds"
              :expanding-ids="commentExpandingIds"
              :pinning-ids="commentPinningIds"
              :editing-ids="commentEditingIds"
              :loading="commentsPending && !commentsLoaded"
              :allow-creation="siteSettings.settings.value.content.allowComments"
              :sort="commentSort"
              :on-submit-comment="submitComment"
              @comment-expand-children="expandCommentChildren"
              @comment-like="toggleCommentLike"
              @comment-delete="deleteComment"
              @comment-edit="handleCommentEdit"
              @comment-pin="handleCommentPin"
              @load-more="loadMoreComments"
              @sort-change="handleCommentSortChange"
              @view-user="handleViewUser"
              @comment-report="({ commentId }) => report.open({ targetType: 'COMMENT', targetId: commentId })"
            />
          </div>
        </section>
      </div>
    </template>

    <LoadErrorState
      v-else
      data-testid="literature-chapter-error"
      :title="notFound ? t('literature.reader.notFound') : t('literature.reader.loadFailed')"
      message=""
      :pending="workPending || chapterPending"
      :retryable="!notFound"
      :retry-label="t('literature.reader.retry')"
      @retry="retry"
    >
      <template #actions>
        <NuxtLink :to="workPath" class="inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold">
          {{ t('literature.reader.backToWork') }}
        </NuxtLink>
      </template>
    </LoadErrorState>

    <ReportDialog
      :open="report.isOpen.value"
      :submitting="report.submitting.value"
      @submit="report.submit"
      @close="report.close"
    />
  </div>
</template>

<style scoped>
.literature-chapter-reader__bar,
.literature-chapter-reader__settings-layer,
.literature-chapter-reader__main {
  max-width: var(--reader-max-width, 64rem);
  transition: max-width var(--ui-duration-fast, 160ms) var(--md-motion-emphasized);
}

.literature-chapter-reader__bar {
  border-bottom: 1px solid transparent;
  transform: translateZ(0);
  -webkit-backface-visibility: hidden;
  backface-visibility: hidden;
  transition:
    max-width var(--ui-duration-fast, 160ms) var(--md-motion-emphasized),
    border-color var(--ui-duration-fast, 160ms) ease;
}

.literature-chapter-reader.is-scrolled .literature-chapter-reader__bar {
  border-bottom-color: rgba(128, 122, 138, 0.22);
}

@supports (color: color-mix(in srgb, #000, #fff)) {
  .literature-chapter-reader.is-scrolled .literature-chapter-reader__bar {
    border-bottom-color: color-mix(in srgb, var(--md-sys-color-outline-variant) 38%, transparent);
  }
}

/* 毛玻璃与独立合成层挂在伪元素与导览条上，保持外层容器无 transform/backdrop-filter，避免捕获手机端 fixed 目录底抽屉；
   左右通过纯绘制态 box-shadow 封住主内容区边距，既不漏出滚动文字也不增加 scrollWidth。 */
.literature-chapter-toolbar {
  position: sticky;
}

.literature-chapter-toolbar::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background-color: var(--ef-sticky-host-surface, var(--md-sys-color-surface));
  transform: translateZ(0);
  -webkit-backface-visibility: hidden;
  backface-visibility: hidden;
  box-shadow:
    0 -4px 0 2px var(--ef-sticky-host-surface, var(--md-sys-color-surface)),
    -1.25rem 0 0 0 var(--ef-sticky-host-surface, var(--md-sys-color-surface)),
    1.25rem 0 0 0 var(--ef-sticky-host-surface, var(--md-sys-color-surface));
}

@supports (color: color-mix(in srgb, #000, #fff)) and ((backdrop-filter: blur(12px)) or (-webkit-backdrop-filter: blur(12px))) {
  .literature-chapter-toolbar::before {
    background-color: color-mix(in srgb, var(--ef-sticky-host-surface, var(--md-sys-color-surface)) 90%, transparent);
    -webkit-backdrop-filter: blur(14px);
    backdrop-filter: blur(14px);
  }
}

.literature-chapter-reader__settings-layer {
  position: absolute;
  inset-inline: 0;
  top: calc(100% + 0.5rem);
  z-index: 30;
  display: flex;
  justify-content: flex-end;
  pointer-events: none;
}

.literature-chapter-reader__settings-layer > * {
  pointer-events: auto;
}

/* 手机端（< 640px）：在顶栏以下区域弹出半屏 Bottom Sheet，不遮盖全站顶栏 */
.literature-chapter-reader__toc-layer {
  position: fixed;
  inset: 72px 0 0 0;
  z-index: 35;
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  pointer-events: none;
}

.literature-chapter-reader__mobile-scrim {
  position: absolute;
  inset: 0;
  background: rgb(15 23 42 / 0.22);
  pointer-events: none;
}

.literature-chapter-reader__toc {
  position: relative;
  z-index: 1;
  display: flex;
  width: 100%;
  max-height: min(72dvh, 34rem);
  min-width: 0;
  flex-direction: column;
  overflow: hidden;
  border-radius: var(--md-sys-shape-extra-large) var(--md-sys-shape-extra-large) 0 0;
  border-top: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 55%, transparent);
  background: var(--md-sys-color-surface-container-low);
  padding-bottom: env(safe-area-inset-bottom);
  box-shadow: 0 -14px 36px -12px rgb(15 23 42 / 0.18);
  pointer-events: auto;
}

/* 平板与桌面端（>= 640px）：与 Aa 同层级的锚定下拉卡片，无黑幕、不侵入顶栏与侧栏 */
@media (min-width: 640px) {
  .literature-chapter-reader__toc-layer {
    position: absolute;
    inset: auto 0 auto 0;
    top: calc(100% + 0.5rem);
    z-index: 30;
    max-width: var(--reader-max-width, 64rem);
    align-items: flex-start;
  }
  .literature-chapter-reader__mobile-scrim {
    display: none;
  }
  .literature-chapter-reader__toc {
    width: min(100%, 24rem);
    max-height: min(30rem, calc(100dvh - 11rem));
    border-radius: var(--md-sys-shape-extra-large);
    border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 58%, transparent);
    padding-bottom: 0;
    transform-origin: top right;
    box-shadow:
      0 4px 12px -4px rgb(15 23 42 / 0.06),
      0 20px 44px -16px rgb(15 23 42 / 0.16);
  }
}

@media (min-width: 1024px) {
  .literature-chapter-reader__toc {
    width: min(100%, 36rem);
  }
}

.literature-chapter-surface {
  background-color: var(--reader-surface, transparent);
  color: var(--reader-on-surface, var(--md-sys-color-on-surface));
  transition:
    background-color var(--ui-duration-fast, 160ms) var(--md-motion-emphasized),
    color var(--ui-duration-fast, 160ms) var(--md-motion-emphasized);
}

.literature-chapter-reader[data-reader-theme]:not([data-reader-theme='default']) .literature-chapter-surface {
  --md-sys-color-on-surface: var(--reader-on-surface);
  --md-sys-color-on-surface-variant: var(--reader-on-surface-muted);
  border-radius: var(--md-sys-shape-extra-large);
  padding-inline: 1.25rem;
}

@media (min-width: 640px) {
  .literature-chapter-reader[data-reader-theme]:not([data-reader-theme='default']) .literature-chapter-surface {
    padding-inline: 2.5rem;
  }
}

.literature-chapter-reader[data-reader-theme='dark'] .literature-chapter-surface {
  --rich-code-bg: rgba(208, 188, 255, 0.125);
  --rich-pre-bg: rgba(208, 188, 255, 0.08);
  --rich-hr-bg: rgba(156, 163, 175, 0.28);
  --quote-bg: rgba(208, 188, 255, 0.085);
  --quote-fg: #e4e6eb;
  --quote-strong: #f3f4f6;
}

.literature-chapter-header__title {
  font-family: var(--reader-font-family, inherit);
  color: var(--reader-on-surface, var(--md-sys-color-on-surface));
}

.literature-chapter-header__meta {
  color: var(--reader-on-surface-muted, var(--md-sys-color-on-surface-variant));
}

/* 章末同色阶轻巧翻页块 */
.chapter-pager-card {
  display: flex;
  min-height: 3.75rem;
  min-width: 0;
  flex-direction: column;
  justify-content: center;
  gap: 0.2rem;
  border-radius: var(--md-sys-shape-large);
  background: var(--reader-surface-container, var(--md-sys-color-surface-container-low));
  padding: 0.75rem 1rem;
  transition: background-color var(--ui-duration-fast, 160ms) var(--md-motion-emphasized);
}

.chapter-pager-card:hover {
  background: var(--reader-surface-container-hover, var(--md-sys-color-surface-container-high));
}

@media (min-width: 640px) {
  .chapter-pager-card--next {
    align-items: flex-end;
    text-align: right;
  }
}

.chapter-pager-card__eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--reader-on-surface-muted, var(--md-sys-color-on-surface-variant));
}

.chapter-pager-card__title {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 1;
  overflow: hidden;
  font-size: 0.875rem;
  font-weight: 600;
  line-height: 1.45;
  color: var(--reader-on-surface, var(--md-sys-color-on-surface));
  overflow-wrap: anywhere;
}

.chapter-pager-end {
  color: var(--reader-on-surface-muted, var(--md-sys-color-on-surface-variant));
}

.chapter-comments-toggle {
  display: flex;
  min-height: 3.25rem;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  border-radius: var(--md-sys-shape-large);
  background: var(--reader-surface-container, var(--md-sys-color-surface-container-low));
  padding: 0.75rem 1rem;
  font-size: 0.875rem;
  color: var(--reader-on-surface, var(--md-sys-color-on-surface));
  transition: background-color var(--ui-duration-fast, 160ms) var(--md-motion-emphasized);
}

.chapter-comments-toggle:hover {
  background: var(--reader-surface-container-hover, var(--md-sys-color-surface-container-high));
}

.chapter-comments-toggle__meta {
  color: var(--reader-on-surface-muted, var(--md-sys-color-on-surface-variant));
}

.reader-popover-enter-active {
  transition:
    opacity var(--ui-duration-fast, 160ms) var(--md-motion-emphasized-decelerate),
    transform var(--ui-duration-fast, 160ms) var(--md-motion-emphasized-decelerate);
}
.reader-popover-leave-active {
  transition:
    opacity var(--ui-duration-fast, 160ms) var(--md-motion-emphasized-accelerate),
    transform var(--ui-duration-fast, 160ms) var(--md-motion-emphasized-accelerate);
}
.reader-popover-enter-from,
.reader-popover-leave-to {
  opacity: 0;
  transform: translateY(-0.375rem);
}

.reader-toc-enter-active { transition: opacity 180ms var(--md-motion-emphasized-decelerate); }
.reader-toc-leave-active { transition: opacity 140ms var(--md-motion-emphasized-accelerate); }
.reader-toc-enter-active .literature-chapter-reader__toc { transition: transform 220ms var(--md-motion-emphasized-decelerate); }
.reader-toc-leave-active .literature-chapter-reader__toc { transition: transform 160ms var(--md-motion-emphasized-accelerate); }
.reader-toc-enter-from, .reader-toc-leave-to { opacity: 0; }
.reader-toc-enter-from .literature-chapter-reader__toc,
.reader-toc-leave-to .literature-chapter-reader__toc {
  transform: translateY(100%);
}

@media (min-width: 640px) {
  .reader-toc-enter-from .literature-chapter-reader__toc,
  .reader-toc-leave-to .literature-chapter-reader__toc {
    transform: translateY(-0.5rem) scale(0.985);
  }
}

@media (prefers-reduced-motion: reduce) {
  .literature-chapter-reader__bar,
  .literature-chapter-reader__settings-layer,
  .literature-chapter-reader__main {
    transition: none;
  }
  .reader-popover-enter-active, .reader-popover-leave-active { transition: opacity var(--ui-duration-reduced) linear; }
  .reader-popover-enter-from, .reader-popover-leave-to { transform: none; }
  .reader-toc-enter-active, .reader-toc-leave-active { transition: opacity var(--ui-duration-reduced) linear; }
  .reader-toc-enter-active .literature-chapter-reader__toc, .reader-toc-leave-active .literature-chapter-reader__toc { transition: none; }
  .reader-toc-enter-from .literature-chapter-reader__toc, .reader-toc-leave-to .literature-chapter-reader__toc { transform: none; }
}
</style>

<style>
.dark .literature-chapter-reader__mobile-scrim {
  background: rgb(0 0 0 / 0.45);
}
@media (min-width: 640px) {
  .dark .literature-chapter-reader__toc {
    box-shadow: 0 22px 48px -16px rgb(0 0 0 / 0.58);
  }
}
</style>
