<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import type { LiteratureBookData } from '../../../types/content'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'

const props = defineProps<{ items: LiteratureBookData[] }>()
const { t } = useI18n()
const activeIndex = ref(0)
const paused = ref(false)
const failedCovers = ref<Set<string>>(new Set())
let rotationTimer: ReturnType<typeof setInterval> | null = null

const activeBook = computed(() => props.items[activeIndex.value] ?? null)
const rankedBooks = computed(() => props.items.slice(0, 6))
const activeCoverUrl = computed(() => activeBook.value ? safeImageUrl(activeBook.value.coverUrl) : '')
const activeHasCover = computed(() => Boolean(activeBook.value && activeCoverUrl.value && !failedCovers.value.has(String(activeBook.value.id))))
const visibleTags = computed(() => activeBook.value?.tags.slice(0, 3) ?? [])

function stopRotation() {
  if (rotationTimer) clearInterval(rotationTimer)
  rotationTimer = null
}

function startRotation() {
  stopRotation()
  if (paused.value || props.items.length < 2 || typeof window === 'undefined') return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  rotationTimer = setInterval(() => move(1), 8000)
}

function selectBook(index: number) {
  if (index < 0 || index >= props.items.length) return
  activeIndex.value = index
  startRotation()
}

function move(direction: -1 | 1) {
  if (props.items.length < 2) return
  activeIndex.value = (activeIndex.value + direction + props.items.length) % props.items.length
}

function pauseRotation() {
  paused.value = true
  stopRotation()
}

function resumeRotation() {
  paused.value = false
  startRotation()
}

function markCoverFailed(book: LiteratureBookData) {
  failedCovers.value = new Set([...failedCovers.value, String(book.id)])
}

watch(() => props.items.map(item => item.id).join('|'), () => {
  if (activeIndex.value >= props.items.length) activeIndex.value = 0
  startRotation()
})

onMounted(startRotation)
onBeforeUnmount(stopRotation)
</script>

<template>
  <section
    v-if="activeBook"
    data-testid="literature-feature-carousel"
    class="grid overflow-hidden border-y border-slate-200 bg-white lg:grid-cols-[minmax(0,1.25fr)_minmax(18rem,0.75fr)] dark:border-slate-800 dark:bg-slate-950"
    @mouseenter="pauseRotation"
    @mouseleave="resumeRotation"
    @focusin="pauseRotation"
    @focusout="resumeRotation"
  >
    <article class="grid min-h-72 grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-5 p-5 sm:grid-cols-[minmax(12rem,0.65fr)_minmax(0,1.35fr)] sm:items-stretch sm:gap-0 sm:p-0">
      <div data-testid="literature-carousel-frame" class="relative aspect-[3/4] w-full overflow-hidden rounded-md bg-slate-100 shadow-sm ring-1 ring-slate-900/10 sm:aspect-auto sm:h-full sm:min-h-[26rem] sm:rounded-none sm:shadow-none sm:ring-0 dark:bg-slate-800 dark:ring-white/10">
        <img
          v-if="activeHasCover"
          data-testid="literature-carousel-cover"
          class="absolute inset-0 h-full w-full object-cover"
          :src="activeCoverUrl"
          :alt="activeBook.title"
          loading="eager"
          @error="markCoverFailed(activeBook)"
        >
        <ContentCoverPlaceholder v-else kind="literature" :title="activeBook.title" />
        <div class="pointer-events-none absolute inset-y-0 left-0 w-1 bg-black/25 mix-blend-multiply dark:bg-black/40" />
        <span class="absolute left-2 top-2 rounded bg-white/90 px-2 py-1 text-[11px] font-black tabular-nums text-slate-900 shadow-sm backdrop-blur dark:bg-slate-950/80 dark:text-white">
          {{ String(activeIndex + 1).padStart(2, '0') }}
        </span>
      </div>

      <div class="flex min-w-0 flex-col justify-center py-1 sm:p-8 xl:p-10">
        <h3 data-testid="literature-carousel-title" aria-live="polite" class="line-clamp-3 text-xl font-bold leading-snug text-slate-950 dark:text-white sm:text-2xl">{{ activeBook.title }}</h3>
        <p class="mt-3 line-clamp-4 text-sm leading-6 text-slate-600 dark:text-slate-300">{{ activeBook.summary }}</p>
        <div v-if="visibleTags.length" class="mt-4 flex flex-wrap gap-1.5">
          <span v-for="tag in visibleTags" :key="tag" class="rounded bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">{{ tag }}</span>
        </div>
        <div class="mt-3 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <UIcon name="i-lucide-pen-line" class="size-3.5 shrink-0" />
          <span class="truncate font-semibold text-slate-700 dark:text-slate-200">{{ activeBook.author }}</span>
        </div>

        <dl data-testid="literature-carousel-metrics" class="mt-5 grid grid-cols-2 border-y border-slate-200 sm:grid-cols-4 dark:border-slate-800">
          <div class="min-w-0 px-2 py-2.5 first:pl-0 sm:px-3">
            <dt class="flex items-center gap-1 text-[10px] text-slate-400 dark:text-slate-500"><UIcon name="i-lucide-file-text" class="size-3" />{{ t('pages.literature.metrics.words') }}</dt>
            <dd class="mt-1 truncate text-xs font-semibold text-slate-700 dark:text-slate-200">{{ activeBook.words }}</dd>
          </div>
          <div class="min-w-0 border-l border-slate-200 px-2 py-2.5 sm:px-3 dark:border-slate-800">
            <dt class="flex items-center gap-1 text-[10px] text-slate-400 dark:text-slate-500"><UIcon name="i-lucide-clock-3" class="size-3" />{{ t('pages.literature.metrics.readingTime') }}</dt>
            <dd class="mt-1 truncate text-xs font-semibold text-slate-700 dark:text-slate-200">{{ activeBook.readingMinutes > 0 ? t('pages.literature.readingMinutes', { count: activeBook.readingMinutes }) : '—' }}</dd>
          </div>
          <div class="min-w-0 border-t border-slate-200 px-2 py-2.5 pl-0 sm:border-l sm:border-t-0 sm:px-3 dark:border-slate-800">
            <dt class="flex items-center gap-1 text-[10px] text-slate-400 dark:text-slate-500"><UIcon name="i-lucide-eye" class="size-3" />{{ t('pages.literature.metrics.views') }}</dt>
            <dd class="mt-1 truncate text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200">{{ activeBook.views }}</dd>
          </div>
          <div class="min-w-0 border-l border-t border-slate-200 px-2 py-2.5 pr-0 sm:border-t-0 sm:px-3 sm:pr-0 dark:border-slate-800">
            <dt class="flex items-center gap-1 text-[10px] text-slate-400 dark:text-slate-500"><UIcon name="i-lucide-heart" class="size-3" />{{ t('pages.literature.metrics.likes') }}</dt>
            <dd class="mt-1 truncate text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200">{{ activeBook.likes }}</dd>
          </div>
        </dl>

        <div v-if="items.length > 1" class="mt-5 flex items-center justify-between gap-4">
          <div class="flex items-center gap-1.5" aria-hidden="true">
            <span v-for="(book, index) in items" :key="book.id" class="h-1.5 rounded-full transition-[width,background-color]" :class="index === activeIndex ? 'w-5 bg-blue-600' : 'w-1.5 bg-slate-300 dark:bg-slate-700'" />
          </div>
          <div class="flex shrink-0 gap-2">
            <button type="button" data-testid="literature-carousel-previous" class="carousel-arrow" :aria-label="t('pages.literature.shelves.popular.previous')" @click="move(-1)"><UIcon name="i-lucide-chevron-left" class="size-4" /></button>
            <button type="button" data-testid="literature-carousel-next" class="carousel-arrow" :aria-label="t('pages.literature.shelves.popular.next')" @click="move(1)"><UIcon name="i-lucide-chevron-right" class="size-4" /></button>
          </div>
        </div>
      </div>
    </article>

    <aside class="border-t border-slate-200 p-5 lg:border-l lg:border-t-0 lg:p-6 dark:border-slate-800">
      <h3 class="mb-2 text-sm font-bold text-slate-900 dark:text-slate-100">{{ t('pages.literature.shelves.popular.ranking') }}</h3>
      <ol class="divide-y divide-slate-100 dark:divide-slate-800">
        <li v-for="(book, index) in rankedBooks" :key="book.id">
          <button
            type="button"
            data-testid="literature-carousel-rank"
            class="grid w-full grid-cols-[2.25rem_minmax(0,1fr)] gap-3 rounded px-2 py-2.5 text-left transition-colors"
            :class="index === activeIndex ? 'bg-blue-50 dark:bg-blue-950/40' : 'hover:bg-slate-50 dark:hover:bg-slate-900'"
            :aria-label="t('pages.literature.shelves.popular.selectBook', { title: book.title })"
            @click="selectBook(index)"
          >
            <span class="pt-0.5 text-sm font-black tabular-nums" :class="index === activeIndex ? 'text-blue-600 dark:text-blue-400' : 'text-slate-300 dark:text-slate-600'">{{ String(index + 1).padStart(2, '0') }}</span>
            <span class="min-w-0">
              <span class="block line-clamp-1 text-sm font-semibold text-slate-900 dark:text-slate-100">{{ book.title }}</span>
              <span class="mt-1 block truncate text-xs text-slate-500 dark:text-slate-400">{{ book.author }} · {{ book.words }}</span>
            </span>
          </button>
        </li>
      </ol>
    </aside>
  </section>
</template>

<style scoped>
.carousel-arrow{display:grid;height:2.25rem;width:2.25rem;place-items:center;border-radius:9999px;border:1px solid rgb(226 232 240);background:white;color:rgb(51 65 85);transition:background-color .2s,color .2s}.carousel-arrow:hover{background:rgb(239 246 255);color:rgb(37 99 235)}.carousel-arrow:focus-visible{outline:2px solid rgb(59 130 246);outline-offset:2px}.dark .carousel-arrow{border-color:rgb(51 65 85);background:rgb(15 23 42);color:rgb(203 213 225)}
</style>
