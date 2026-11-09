<script setup lang="ts">
/**
 * 小说的单章阅读页：正文、上一章 / 下一章、目录。评论、点赞等互动都在作品页。
 *
 * 作品（页头与目录）和章节（正文与前后章）分开取、并行取：翻章时作品不变，本次访问里取过就沿用。
 * 首屏在服务端取好；章节不存在时服务端直接回 404，分级不够时显示分级提示。
 */
import { computed, ref, watch } from 'vue'
import { createError, useAsyncData, useI18n, useRequestFetch, useRoute, useRuntimeConfig } from '#imports'
import ArticleRichText from '../../../../components/content/detail/ArticleRichText.vue'
import ContentRatingGate from '../../../../components/content/detail/ContentRatingGate.vue'
import LiteratureTableOfContents from '../../../../components/content/detail/LiteratureTableOfContents.vue'
import ModalDialog from '../../../../components/ui/ModalDialog.vue'
import { useAuthSession } from '../../../../composables/auth/useAuthSession'
import { useSeo } from '../../../../composables/ui/useSeo'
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

const { t, locale } = useI18n()
const { sessionKey } = useAuthSession()
const route = useRoute()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
const requestFetch = import.meta.server ? useRequestFetch() as ArticleDetailFetcher : undefined
const articleId = computed(() => routeParamId(route.params.id))
const chapterId = computed(() => routeParamId(route.params.chapterId))
const workPath = computed(() => `/literature/${articleId.value}`)
const tocOpen = ref(false)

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
  <div data-testid="literature-chapter-page" class="mx-auto w-full max-w-3xl pb-28 lg:pb-10">
    <ContentRatingGate v-if="isRatingRestricted" />

    <template v-else-if="ready">
      <nav class="mb-4 flex items-center gap-2">
        <NuxtLink :to="workPath" data-testid="literature-chapter-work-link" class="inline-flex h-10 min-w-0 items-center gap-2 rounded-full px-3 text-sm font-medium text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)]">
          <UIcon name="i-lucide-arrow-left" class="size-4 shrink-0" />
          <span class="truncate">{{ ready.work.title }}</span>
        </NuxtLink>
        <button type="button" data-testid="literature-chapter-toc-open" class="ml-auto inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium hover:bg-[var(--md-sys-color-surface-container-high)]" @click="tocOpen = true">
          <UIcon name="i-lucide-list" class="size-4" />
          {{ t('literature.reader.toc') }}
        </button>
      </nav>

      <article data-testid="literature-chapter-surface" class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface)] px-5 py-8 sm:px-10 sm:py-12">
        <header class="mb-8 text-center">
          <p v-if="chapterNumber" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('literature.reader.position', { current: chapterNumber, total: ready.work.chapters.length }) }}</p>
          <h1 data-testid="literature-chapter-title" class="mt-2 text-2xl font-bold leading-tight sm:text-3xl">{{ ready.chapter.title }}</h1>
          <p class="mt-3 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('literature.reader.words', { count: formattedWords }) }}
            <template v-if="ready.chapter.publishedAt"> · {{ t('literature.reader.publishedAt', { date: ready.chapter.publishedAt }) }}</template>
          </p>
        </header>
        <ArticleRichText :html="ready.chapter.bodyHtml" variant="reading" />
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
      <p class="mt-6 text-center">
        <NuxtLink :to="`${workPath}#comments`" class="text-sm font-medium text-[var(--md-sys-color-primary)]">{{ t('literature.reader.comments') }}</NuxtLink>
      </p>
    </template>

    <section v-else data-testid="literature-chapter-error" class="mx-auto flex min-h-56 max-w-2xl flex-col items-center justify-center gap-3 rounded-lg bg-[var(--md-sys-color-surface-container-low)] p-6 text-center">
      <UIcon name="i-lucide-file-warning" class="size-7 text-[var(--md-sys-color-on-surface-variant)]" />
      <h1 class="text-lg font-semibold">{{ notFound ? t('literature.reader.notFound') : t('literature.reader.loadFailed') }}</h1>
      <div class="flex flex-wrap justify-center gap-2">
        <button v-if="!notFound" type="button" class="h-10 rounded-full bg-[var(--md-sys-color-primary)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-primary)]" @click="retry">{{ t('literature.reader.retry') }}</button>
        <NuxtLink :to="workPath" class="inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold">{{ t('literature.reader.backToWork') }}</NuxtLink>
      </div>
    </section>

    <ModalDialog :open="tocOpen" data-testid="literature-chapter-toc" icon="i-lucide-list" :title="t('literature.reader.toc')" max-width="36rem" @close="tocOpen = false">
      <LiteratureTableOfContents v-if="ready" :article-id="ready.work.id" :chapters="ready.work.chapters" :current-chapter-id="ready.chapter.id" />
      <template #actions>
        <md-text-button @click="tocOpen = false">{{ t('literature.reader.closeToc') }}</md-text-button>
      </template>
    </ModalDialog>
  </div>
</template>

<style scoped>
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
