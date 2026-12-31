<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n, useRoute } from '#imports'
import type { LiteratureDetailDTO } from '../../../features/content/model/literatureDetail'
import { resolveResumedChapter } from '../../../features/content/model/literatureReaderPreferences'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useLiteratureReadingProgress } from '../../../composables/content/useLiteratureReaderPreferences'
import ContentCoverBanner from './ContentCoverBanner.vue'
import ContentMetricGrid from '../common/ContentMetricGrid.vue'
import ActionLink from '../../ui/ActionLink.vue'
import LiteratureTableOfContents from './LiteratureTableOfContents.vue'

type ReadingWork = Pick<LiteratureDetailDTO, 'id' | 'title' | 'coverUrl' | 'coverWidth' | 'coverHeight' | 'wordCount' | 'readingMinutes' | 'chapters' | 'latestChapterAt'>
const props = withDefaults(defineProps<{ work: ReadingWork, showCover?: boolean, loading?: boolean }>(), { showCover: false, loading: false })
const emit = defineEmits<{ 'cover-error': [] }>()
const { t, locale } = useI18n()
const route = useRoute()
const { currentUser } = useAuthSession()
const { savedProgress, loadProgress } = useLiteratureReadingProgress()
const contentsOpen = ref(false)
const tocReversed = ref(false)
const contentsToggle = ref<HTMLButtonElement | null>(null)

function closeContents() {
  contentsOpen.value = false
  contentsToggle.value?.focus({ preventScroll: true })
}

// 保留旧目录锚点的访问方式；按钮本身直接在卡片内展开。
function openContentsFromHash() {
  if (route.hash === '#literature-toc') contentsOpen.value = true
}
function syncWorkProgress() {
  if (typeof window === 'undefined' || props.loading || !props.work.id) return
  void loadProgress(props.work.id)
}
onMounted(() => {
  openContentsFromHash()
  syncWorkProgress()
})
watch(() => route.hash, openContentsFromHash)
watch(() => props.work.id, () => {
  contentsOpen.value = false
  openContentsFromHash()
})
watch(
  [() => props.work.id, () => props.loading, () => currentUser.value?.id ?? null],
  syncWorkProgress
)

const firstChapterPath = computed(() => {
  const first = props.work.chapters[0]
  return first ? `/literature/${props.work.id}/chapters/${first.id}` : ''
})

const resumedChapter = computed(() => {
  const resolved = resolveResumedChapter(props.work.chapters, savedProgress(props.work.id))
  if (!resolved) return null
  return {
    chapter: props.work.chapters[resolved.index]!,
    number: resolved.index + 1,
    path: `/literature/${props.work.id}/chapters/${resolved.chapterId}`
  }
})

const primaryReadingPath = computed(() => resumedChapter.value?.path ?? firstChapterPath.value)
const primaryReadingLabel = computed(() => resumedChapter.value
  ? t('literature.detail.continueReading', { chapter: resumedChapter.value.number })
  : t('literature.detail.startReading'))

const latestChapter = computed(() => props.work.chapters.at(-1))
const metrics = computed(() => [
  { key: 'words', icon: 'i-lucide-file-text', label: t('pages.literature.metrics.words'), value: t('literature.detail.words', { count: new Intl.NumberFormat(locale.value).format(props.work.wordCount) }) },
  { key: 'time', icon: 'i-lucide-clock-3', label: t('pages.literature.metrics.readingTime'), value: props.work.readingMinutes > 0 ? t('literature.detail.minutes', { count: props.work.readingMinutes }) : '—' },
  { key: 'chapters', icon: 'i-lucide-list', label: t('literature.detail.toc'), value: t('literature.detail.chapterCount', { count: props.work.chapters.length }) },
  { key: 'updated', icon: 'i-lucide-calendar-days', label: t('literature.detail.updated'), value: props.work.latestChapterAt || '—' }
])
</script>

<template>
  <article :data-testid="loading ? 'literature-reading-surface-skeleton' : 'literature-reading-surface'" :aria-label="t('literature.detail.readingGuide')" class="literature-reading-card rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5">
    <div :data-testid="loading ? 'literature-guide-skeleton' : 'literature-reading-guide'" class="literature-reading-guide" :class="{ 'has-cover': loading || showCover, 'has-chapters': loading || work.chapters.length > 0 }">
      <div v-if="loading || showCover" class="literature-reading-guide__cover">
        <div v-if="loading" class="ef-shimmer aspect-[3/4] rounded-[var(--md-sys-shape-large)]" />
        <ContentCoverBanner v-else variant="book" data-testid="literature-detail-cover" :url="work.coverUrl" :alt="work.title" :width="work.coverWidth" :height="work.coverHeight" @error="emit('cover-error')" />
      </div>
      <div v-if="loading" class="literature-reading-guide__latest min-w-0">
        <div class="ef-shimmer h-4 w-16 max-w-full rounded" /><div class="ef-shimmer mt-1 h-5 w-40 max-w-full rounded" />
      </div>
      <NuxtLink v-else-if="latestChapter" data-testid="literature-latest-chapter" :to="`/literature/${work.id}/chapters/${latestChapter.id}`" :title="latestChapter.title" class="literature-reading-guide__latest block min-w-0 text-sm hover:text-[var(--md-sys-color-primary)]">
        <span class="block text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('literature.detail.updatedTo') }}</span>
        <span class="mt-1 flex items-center gap-2 font-semibold">
          <span class="line-clamp-3 min-w-0 [overflow-wrap:anywhere]">{{ latestChapter.title }}</span>
          <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0" aria-hidden="true" />
        </span>
      </NuxtLink>
      <ContentMetricGrid v-if="loading || work.chapters.length" data-testid="literature-reading-metrics" class="literature-reading-guide__metrics">
        <template v-if="loading">
          <div v-for="index in 4" :key="index">
            <div class="ef-shimmer h-4 w-16 max-w-full rounded" /><div class="ef-shimmer mt-1 h-5 w-24 max-w-full rounded" />
          </div>
        </template>
        <template v-else>
          <div v-for="metric in metrics" :key="metric.key" :data-testid="`literature-reading-metric-${metric.key}`">
            <dt class="flex items-center gap-1.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <UIcon :name="metric.icon" class="size-3.5 shrink-0" />{{ metric.label }}
            </dt>
            <dd :data-testid="metric.key === 'chapters' ? 'literature-detail-chapter-count' : undefined" class="mt-1 break-words text-sm font-semibold tabular-nums [overflow-wrap:anywhere]">
              {{ metric.value }}
            </dd>
          </div>
        </template>
      </ContentMetricGrid>
      <nav v-if="loading || primaryReadingPath" class="literature-reading-guide__actions" :aria-label="t('literature.detail.readingGuide')">
        <template v-if="loading">
          <div class="ef-shimmer h-10 w-28 rounded-full" /><div class="ef-shimmer h-10 w-20 rounded-full" />
        </template>
        <template v-else>
          <ActionLink data-testid="literature-start-reading" :to="primaryReadingPath" icon="i-lucide-book-open-text">
            {{ primaryReadingLabel }}
          </ActionLink>
          <button ref="contentsToggle" type="button" data-testid="literature-browse-contents" :aria-expanded="contentsOpen" aria-controls="literature-toc" class="ui-action ui-action--tonal" @click="contentsOpen = !contentsOpen" @keydown.esc.stop.prevent="closeContents">
            {{ contentsOpen ? t('literature.detail.collapseToc') : t('literature.detail.toc') }}
            <UIcon :name="contentsOpen ? 'i-lucide-chevron-up' : 'i-lucide-list'" class="size-4 shrink-0" aria-hidden="true" />
            <md-ripple />
          </button>
        </template>
      </nav>
    </div>
    <section v-if="!loading && work.chapters.length" id="literature-toc" data-testid="literature-toc-section" aria-labelledby="literature-guide-toc-title" :aria-hidden="!contentsOpen" :inert="!contentsOpen" class="literature-reading-contents scroll-mt-24" :class="{ 'is-open': contentsOpen }" @keydown.esc.stop.prevent="closeContents">
      <div class="literature-reading-contents__body">
        <div class="mt-4 border-t border-[var(--md-sys-color-outline-variant)] pt-4">
          <div class="mb-3 flex items-center justify-between gap-2">
            <h2 id="literature-guide-toc-title" class="text-sm font-semibold">
              {{ t('literature.detail.toc') }}
            </h2>
            <button
              v-if="work.chapters.length > 1"
              type="button"
              data-testid="literature-guide-toc-order"
              class="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]"
              @click="tocReversed = !tocReversed"
            >
              <UIcon :name="tocReversed ? 'i-lucide-arrow-up-narrow-wide' : 'i-lucide-arrow-down-narrow-wide'" class="size-3.5 shrink-0" aria-hidden="true" />
              <span>{{ t(tocReversed ? 'literature.reader.sortDesc' : 'literature.reader.sortAsc') }}</span>
            </button>
          </div>
          <div data-testid="literature-guide-toc-list" class="max-h-80 overflow-y-auto overscroll-contain">
            <LiteratureTableOfContents
              :article-id="work.id"
              :chapters="work.chapters"
              :current-chapter-id="resumedChapter?.chapter.id ?? ''"
              :reversed="tocReversed"
              :show-word-count="false"
            />
          </div>
        </div>
      </div>
    </section>
  </article>
</template>

<style scoped>
.literature-reading-card { container: literature-reading / inline-size; min-width: 0; }
.literature-reading-guide { display: grid; min-width: 0; grid-template-columns: minmax(0, 1fr); grid-template-areas: 'latest' 'metrics' 'actions'; align-items: center; gap: 1rem 1.25rem; }
.literature-reading-guide.has-cover { grid-template-columns: 6rem minmax(0, 1fr); grid-template-areas: 'cover latest' 'metrics metrics' 'actions actions'; }
.literature-reading-guide.has-cover:not(.has-chapters) { grid-template-columns: 6rem; grid-template-areas: 'cover'; }
.literature-reading-guide__cover { grid-area: cover; min-width: 0; }
.literature-reading-guide__latest { grid-area: latest; }
.literature-reading-guide__metrics { grid-area: metrics; }
.literature-reading-guide__actions { grid-area: actions; display: flex; min-width: 0; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.literature-reading-contents { display: grid; grid-template-rows: 0fr; min-width: 0; opacity: 0; transition: grid-template-rows var(--ui-duration-exit) var(--md-motion-emphasized-accelerate), opacity var(--ui-duration-exit) var(--md-motion-emphasized-accelerate); }
.literature-reading-contents.is-open { grid-template-rows: 1fr; opacity: 1; transition-duration: var(--ui-duration-enter); transition-timing-function: var(--md-motion-emphasized-decelerate); }
.literature-reading-contents__body { min-height: 0; overflow: hidden; visibility: hidden; transition: visibility 0s var(--ui-duration-exit); }
.literature-reading-contents.is-open .literature-reading-contents__body { visibility: visible; transition-delay: 0s; }
@container literature-reading (min-width: 28rem) {
  .literature-reading-guide.has-cover { grid-template-columns: 9rem minmax(0, 1fr); }
  .literature-reading-guide.has-cover.has-chapters { grid-template-areas: 'cover latest' 'cover metrics' 'cover actions'; }
  .literature-reading-guide.has-cover:not(.has-chapters) { grid-template-columns: 9rem; }
}
@media (prefers-reduced-motion: reduce) {
  .literature-reading-contents, .literature-reading-contents__body { transition: none; }
}
</style>
