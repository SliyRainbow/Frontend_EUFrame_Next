<script setup lang="ts">
import LoadErrorState from '../../../../components/ui/LoadErrorState.vue'
/**
 * 小说的单章阅读页：正文、上一章 / 下一章、目录。评论、点赞等互动都在作品页。
 *
 * 作品（页头与目录）和章节（正文与前后章）分开取、并行取：翻章时作品不变，本次访问里取过就沿用。
 * 首屏在服务端取好；章节不存在时服务端直接回 404，分级不够时显示分级提示。
 */
import { computed, nextTick, ref, watch } from 'vue'
import { createError, useAsyncData, useI18n, useRequestFetch, useRoute, useRuntimeConfig } from '#imports'
import RichTextContent from '../../../../components/common/RichTextContent.vue'
import ContentRatingGate from '../../../../components/content/detail/ContentRatingGate.vue'
import LiteratureTableOfContents from '../../../../components/content/detail/LiteratureTableOfContents.vue'
import IconButton from '../../../../components/ui/IconButton.vue'
import { useAuthSession } from '../../../../composables/auth/useAuthSession'
import { useSeo } from '../../../../composables/ui/useSeo'
import { useReducedMotion } from '../../../../composables/ui/useReducedMotion'
import { useViewHistoryRecording } from '../../../../composables/recommendation/useViewHistoryRecording'
import {
  isArticleNotFoundError,
  isArticleRatingRestrictedError,
  ratingRestrictedErrorPayload,
  type ArticleDetailFetcher
} from '../../../../features/content/api/article-detail'
import { fetchContentArticle } from '../../../../features/content/api/content-article'
import { fetchReadableLiteratureChapter } from '../../../../features/content/api/literature-chapters'
import { mapContentArticleToLiteratureDetail } from '../../../../features/content/presentation/content-literature-detail'
import { formatContentDate } from '../../../../features/content/presentation/content-detail-presentation'
import { richTextToPlainText } from '../../../../features/content/presentation/rich-text-sanitizer'
import { isValidId, routeParamId } from '../../../../utils/id'
import { UI_TRANSITION_MS } from '../../../../utils/ui-motion'

const { t, locale } = useI18n()
const { sessionKey } = useAuthSession()
const route = useRoute()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
const requestFetch = import.meta.server ? useRequestFetch() as ArticleDetailFetcher : undefined
const articleId = computed(() => routeParamId(route.params.id))
const chapterId = computed(() => routeParamId(route.params.chapterId))
const workPath = computed(() => `/literature/${articleId.value}`)
const tocOpen = ref(false)
const tocToggle = ref<HTMLButtonElement | null>(null)
const tocPanel = ref<HTMLElement | null>(null)
const tocBody = ref<HTMLElement | null>(null)
const reducedMotion = useReducedMotion()

function closeToc() {
  if (!tocOpen.value) return
  tocOpen.value = false
  tocToggle.value?.focus({ preventScroll: true })
}

function selectChapter(id: string) {
  if (id === chapterId.value) closeToc()
  else tocOpen.value = false
}

watch(tocOpen, (open, _previous, onCleanup) => {
  if (!open || typeof document === 'undefined') return
  const dismissOutside = (event: PointerEvent) => {
    const target = event.target
    if (target instanceof Node && !tocPanel.value?.contains(target) && !tocToggle.value?.contains(target)) tocOpen.value = false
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
watch([tocOpen, tocBody, chapterId], async () => {
  await nextTick()
  revealCurrentChapter()
}, { flush: 'post' })
watch(tocBody, (body, _previous, onCleanup) => {
  if (!body || typeof ResizeObserver === 'undefined') return
  const observer = new ResizeObserver(revealCurrentChapter)
  observer.observe(body)
  onCleanup(() => observer.disconnect())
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
    const work = mapContentArticleToLiteratureDetail(await fetchContentArticle(id, { baseURL: apiBase, fetcher: requestFetch }))
    return { id: work.id, title: work.title, coverUrl: work.coverUrl, chapters: work.chapters }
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
  { data: work, error: workError, refresh: refreshWork },
  { data: chapter, error: chapterError, refresh: refreshChapter }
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

useViewHistoryRecording(() => ready.value ? articleId.value : null)
watch(chapterId, () => { tocOpen.value = false })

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
  <div data-testid="literature-chapter-page" class="literature-chapter-reader mx-auto w-full max-w-7xl pb-28 lg:pb-10" :class="{ 'is-toc-open': tocOpen }">
    <ContentRatingGate v-if="isRatingRestricted" />

    <template v-else-if="ready">
      <div data-testid="literature-chapter-toolbar" class="sticky -top-4 z-20 mb-4 bg-[var(--md-sys-color-surface)] sm:-top-5">
        <nav class="flex items-center gap-2 py-2">
          <NuxtLink :to="workPath" data-testid="literature-chapter-work-link" class="inline-flex h-10 min-w-0 items-center gap-2 rounded-full px-3 text-sm font-medium text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)]">
            <UIcon name="i-lucide-arrow-left" class="size-4 shrink-0" />
            <span class="truncate">{{ ready.work.title }}</span>
          </NuxtLink>
          <button ref="tocToggle" type="button" data-testid="literature-chapter-toc-open" :aria-expanded="tocOpen" aria-controls="literature-chapter-toc-panel" class="ui-action ui-action--tonal ml-auto" @click="tocOpen = !tocOpen" @keydown.esc.stop.prevent="closeToc">
            {{ t('literature.reader.toc') }}
            <UIcon :name="tocOpen ? 'i-lucide-chevron-up' : 'i-lucide-list'" class="size-4 shrink-0" aria-hidden="true" />
            <md-ripple />
          </button>
        </nav>

        <Transition name="reader-toc" :duration="reducedMotion ? UI_TRANSITION_MS.reduced : UI_TRANSITION_MS.dialog">
          <div v-show="tocOpen" class="literature-chapter-reader__drawer-layer">
            <aside id="literature-chapter-toc-panel" ref="tocPanel" data-testid="literature-chapter-toc" :inert="!tocOpen" :aria-hidden="!tocOpen" aria-labelledby="literature-chapter-toc-title" class="literature-chapter-reader__toc rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)]" @keydown.esc.stop.prevent="closeToc">
              <header class="flex shrink-0 items-center gap-2 p-4">
                <UIcon name="i-lucide-list" class="size-5 shrink-0 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
                <h2 id="literature-chapter-toc-title" class="text-sm font-semibold">{{ t('literature.reader.toc') }}</h2>
                <span class="ml-auto text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('literature.detail.chapterCount', { count: ready.work.chapters.length }) }}</span>
                <IconButton data-testid="literature-chapter-toc-close" :label="t('literature.reader.closeToc')" icon="i-lucide-x" variant="standard" @click="closeToc" />
              </header>
              <nav ref="tocBody" data-testid="literature-chapter-toc-list" :aria-label="t('literature.reader.toc')" class="min-h-0 overflow-y-auto overscroll-contain px-2 pb-2 [scrollbar-width:thin]">
                <LiteratureTableOfContents :article-id="ready.work.id" :chapters="ready.work.chapters" :current-chapter-id="ready.chapter.id" :show-word-count="false" @select="selectChapter" />
              </nav>
            </aside>
          </div>
        </Transition>
      </div>

      <div class="literature-chapter-reader__layout">
        <div class="literature-chapter-reader__main mx-auto w-full min-w-0 max-w-5xl">
          <article data-testid="literature-chapter-surface" class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface)] px-5 py-8 sm:px-10 sm:py-12">
            <header class="mb-8 text-center">
              <p v-if="chapterNumber" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('literature.reader.position', { current: chapterNumber, total: ready.work.chapters.length }) }}</p>
              <h1 data-testid="literature-chapter-title" class="mt-2 text-2xl font-bold leading-tight sm:text-3xl">{{ ready.chapter.title }}</h1>
              <p class="mt-3 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('literature.reader.words', { count: formattedWords }) }}
                <template v-if="ready.chapter.publishedAt"> · {{ t('literature.reader.publishedAt', { date: ready.chapter.publishedAt }) }}</template>
              </p>
            </header>
            <RichTextContent :html="ready.chapter.bodyHtml" variant="reading" />
          </article>

          <nav data-testid="literature-chapter-pager" :aria-label="t('literature.reader.pager')" class="mt-6 grid grid-cols-2 gap-3">
            <NuxtLink v-if="previousPath" :to="previousPath" data-testid="literature-chapter-previous" class="pager-link">
              <UIcon name="i-lucide-chevron-left" class="size-4 shrink-0" />
              {{ t('literature.reader.previous') }}
            </NuxtLink>
            <span v-else aria-hidden="true" />
            <NuxtLink v-if="nextPath" :to="nextPath" data-testid="literature-chapter-next" class="pager-link justify-end">
              {{ t('literature.reader.next') }}
              <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0" />
            </NuxtLink>
            <span v-else data-testid="literature-chapter-end" class="flex min-h-12 items-center justify-end px-4 text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('literature.reader.end') }}</span>
          </nav>
        </div>
      </div>
    </template>

    <LoadErrorState v-else data-testid="literature-chapter-error" :title="notFound ? t('literature.reader.notFound') : t('literature.reader.loadFailed')" message="" :retryable="!notFound" :retry-label="t('literature.reader.retry')" @retry="retry">
      <template #actions>
        <NuxtLink :to="workPath" class="inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold">{{ t('literature.reader.backToWork') }}</NuxtLink>
      </template>
    </LoadErrorState>
  </div>
</template>

<style scoped>
.literature-chapter-reader { container: literature-reader / inline-size; }
.literature-chapter-reader__layout { display: grid; min-width: 0; grid-template-columns: minmax(0, 1fr) 0px; transition: grid-template-columns var(--ui-duration-exit) var(--md-motion-emphasized-accelerate); }
.literature-chapter-reader__drawer-layer { position: absolute; inset-inline: 0; top: calc(100% + 1rem); display: flex; height: max(8rem, calc(100dvh - 18rem)); justify-content: flex-end; overflow: hidden; pointer-events: none; }
.literature-chapter-reader__toc { display: flex; width: 100%; min-width: 0; max-height: 100%; align-self: flex-start; flex-direction: column; overflow: hidden; pointer-events: auto; }
@container literature-reader (min-width: 32rem) {
  .literature-chapter-reader__toc { width: 22rem; }
}
@container literature-reader (min-width: 72rem) {
  .literature-chapter-reader.is-toc-open .literature-chapter-reader__layout { grid-template-columns: minmax(0, 1fr) 19.5rem; transition-duration: var(--ui-duration-enter); transition-timing-function: var(--md-motion-emphasized-decelerate); }
  .literature-chapter-reader__drawer-layer { height: max(8rem, calc(100dvh - 16rem)); }
  .literature-chapter-reader__toc { width: 18rem; }
}
.reader-toc-enter-active { transition: opacity var(--ui-duration-standard) var(--md-motion-emphasized-decelerate); }
.reader-toc-leave-active { transition: opacity var(--ui-duration-exit) var(--md-motion-emphasized-accelerate); }
.reader-toc-enter-active .literature-chapter-reader__toc { transition: transform var(--ui-duration-enter) var(--md-motion-emphasized-decelerate); }
.reader-toc-leave-active .literature-chapter-reader__toc { transition: transform var(--ui-duration-exit) var(--md-motion-emphasized-accelerate); }
.reader-toc-enter-from, .reader-toc-leave-to { opacity: 0; }
.reader-toc-enter-from .literature-chapter-reader__toc, .reader-toc-leave-to .literature-chapter-reader__toc { transform: translateX(100%); }
@media (prefers-reduced-motion: reduce) {
  .literature-chapter-reader__layout { transition: none; }
  .reader-toc-enter-active, .reader-toc-leave-active { transition: opacity var(--ui-duration-reduced) linear; }
  .reader-toc-enter-active .literature-chapter-reader__toc, .reader-toc-leave-active .literature-chapter-reader__toc { transition: none; }
  .reader-toc-enter-from .literature-chapter-reader__toc, .reader-toc-leave-to .literature-chapter-reader__toc { transform: none; }
}
.pager-link {
  display: flex;
  min-height: 3rem;
  align-items: center;
  gap: 0.5rem;
  border-radius: 9999px;
  background: var(--md-sys-color-surface-container-low);
  padding: 0 1rem;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--md-sys-color-on-surface);
}
.pager-link:hover { background: var(--md-sys-color-surface-container-high); }
</style>
