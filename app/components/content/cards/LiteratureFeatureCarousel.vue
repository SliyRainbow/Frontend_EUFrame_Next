<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import type { LiteratureBookData } from '../../../types/content'
import ContentCardTags from '../common/ContentCardTags.vue'
import LiteratureCoverDeck from './LiteratureCoverDeck.vue'

const props = withDefaults(defineProps<{ items: LiteratureBookData[]; loading?: boolean }>(), { loading: false })
const { t } = useI18n()
const activeIndex = ref(0)
const hovered = ref(false)
const focused = ref(false)
const tagsOpen = ref(false)
const reducedMotion = ref(false)
const pageHidden = ref(false)
const direction = ref(1)
const books = computed(() => props.items.slice(0, 6))
const activeBook = computed(() => books.value[activeIndex.value] ?? null)
const detailHref = computed(() => `/literature/${encodeURIComponent(activeBook.value?.id ?? '')}`)
let rotationTimer: ReturnType<typeof setInterval> | undefined
let motionQuery: MediaQueryList | undefined
let mounted = false

function stopRotation() {
  if (rotationTimer) clearInterval(rotationTimer)
  rotationTimer = undefined
}

function startRotation() {
  stopRotation()
  if (!mounted || props.loading || hovered.value || focused.value || tagsOpen.value || reducedMotion.value || pageHidden.value || books.value.length < 2) return
  rotationTimer = setInterval(() => move(1), 8000)
}

function selectBook(index: number) {
  if (index < 0 || index >= books.value.length) return
  const distance = (index - activeIndex.value + books.value.length) % books.value.length
  if (distance) direction.value = distance <= books.value.length / 2 ? 1 : -1
  activeIndex.value = index
  startRotation()
}

function move(direction: -1 | 1) {
  if (books.value.length > 1) selectBook((activeIndex.value + direction + books.value.length) % books.value.length)
}

function onFocusOut(event: FocusEvent) {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) focused.value = false
}

function syncEnvironment() {
  reducedMotion.value = Boolean(motionQuery?.matches)
  pageHidden.value = document.hidden
  startRotation()
}

watch([hovered, focused, tagsOpen, () => props.loading], startRotation)
watch(() => books.value.map(book => book.id), (ids, previous) => {
  const id = previous?.[activeIndex.value]
  activeIndex.value = Math.max(0, ids.indexOf(id ?? ''))
  startRotation()
})

onMounted(() => {
  mounted = true
  motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  motionQuery.addEventListener('change', syncEnvironment)
  document.addEventListener('visibilitychange', syncEnvironment)
  syncEnvironment()
})
onBeforeUnmount(() => {
  mounted = false
  stopRotation()
  motionQuery?.removeEventListener('change', syncEnvironment)
  document.removeEventListener('visibilitychange', syncEnvironment)
})
</script>

<template>
  <section
    v-if="loading || activeBook"
    :data-testid="loading ? 'literature-popular-skeleton' : 'literature-feature-carousel'"
    class="literature-feature"
    :style="{ '--literature-direction': direction }"
    :aria-label="t('pages.literature.shelves.popular.title')"
    :aria-roledescription="t('pages.literature.shelves.popular.carousel')"
    :aria-busy="loading"
    @mouseenter="hovered = true"
    @mouseleave="hovered = false"
    @focusin="focused = true"
    @focusout="onFocusOut"
    @keydown.left.prevent="move(-1)"
    @keydown.right.prevent="move(1)"
  >
    <div class="literature-feature__layout" :class="{ 'has-ranking': loading || books.length > 1 }">
      <article data-testid="literature-carousel-content" class="literature-feature__content">
        <div class="literature-feature__media">
          <LiteratureCoverDeck :items="books" :active-index="activeIndex" :loading="loading" @select="selectBook" />
        </div>

        <div class="literature-feature__details">
          <template v-if="loading">
            <div class="flex flex-col gap-3" aria-hidden="true">
              <div class="ef-shimmer h-4 w-24 rounded" />
              <div data-testid="literature-popular-skeleton-title" class="ef-shimmer h-16 w-3/4 rounded-[var(--md-sys-shape-large)]" />
              <div class="ef-shimmer h-4 w-1/3 rounded" />
              <div data-testid="literature-popular-skeleton-summary" class="ef-shimmer h-16 w-full rounded-[var(--md-sys-shape-large)]" />
              <div class="ef-shimmer h-6 w-2/3 rounded-full" />
            </div>
            <div data-testid="literature-popular-skeleton-metrics" class="literature-feature__metrics" aria-hidden="true">
              <div v-for="index in 4" :key="index" class="literature-feature__metric ef-shimmer h-14" />
            </div>
            <div class="literature-feature__footer" aria-hidden="true">
              <div class="ef-shimmer h-10 w-28 rounded-full" />
              <div class="ef-shimmer h-10 w-32 rounded-full" />
            </div>
          </template>
          <template v-else-if="activeBook">
            <div :key="activeBook.id" class="literature-feature__story flex min-w-0 flex-col gap-3">
              <p class="flex items-center gap-2 text-xs font-semibold text-[var(--md-sys-color-primary)]">
                <UIcon name="i-lucide-book-open" class="size-4" />
                {{ t('pages.literature.shelves.popular.title') }}
              </p>
              <div aria-live="polite" aria-atomic="true">
                <NuxtLink :to="detailHref" class="literature-feature__title-link hover:text-[var(--md-sys-color-primary)]">
                  <h2 data-testid="literature-carousel-title" class="line-clamp-3 break-words text-xl font-bold leading-snug sm:text-2xl">{{ activeBook.title }}</h2>
                </NuxtLink>
              </div>
              <p class="flex min-w-0 items-center gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                <UIcon name="i-lucide-pen-line" class="size-3.5 shrink-0" />
                <span class="truncate font-medium">{{ activeBook.author }}</span>
              </p>
              <p v-if="activeBook.summary" class="line-clamp-3 break-words text-sm leading-6 text-[var(--md-sys-color-on-surface-variant)]">{{ activeBook.summary }}</p>
              <ContentCardTags :key="activeBook.id" :tags="activeBook.tags" @open-change="tagsOpen = $event" />
            </div>

            <dl :key="`metrics-${activeBook.id}`" data-testid="literature-carousel-metrics" class="literature-feature__metrics literature-feature__metrics--animated">
              <div class="literature-feature__metric">
                <dt class="flex items-center gap-1.5 text-xs text-[var(--md-sys-color-on-surface-variant)]"><UIcon name="i-lucide-file-text" class="size-3.5 shrink-0" />{{ t('pages.literature.metrics.words') }}</dt>
                <dd class="mt-1 truncate text-sm font-semibold">{{ activeBook.words || '—' }}</dd>
              </div>
              <div class="literature-feature__metric">
                <dt class="flex items-center gap-1.5 text-xs text-[var(--md-sys-color-on-surface-variant)]"><UIcon name="i-lucide-clock-3" class="size-3.5 shrink-0" />{{ t('pages.literature.metrics.readingTime') }}</dt>
                <dd class="mt-1 truncate text-sm font-semibold">{{ activeBook.readingMinutes > 0 ? t('pages.literature.readingMinutes', { count: activeBook.readingMinutes }) : '—' }}</dd>
              </div>
              <div class="literature-feature__metric">
                <dt class="flex items-center gap-1.5 text-xs text-[var(--md-sys-color-on-surface-variant)]"><UIcon name="i-lucide-eye" class="size-3.5 shrink-0" />{{ t('pages.literature.metrics.views') }}</dt>
                <dd class="mt-1 truncate text-sm font-semibold tabular-nums">{{ activeBook.views }}</dd>
              </div>
              <div class="literature-feature__metric">
                <dt class="flex items-center gap-1.5 text-xs text-[var(--md-sys-color-on-surface-variant)]"><UIcon name="i-lucide-heart" class="size-3.5 shrink-0" />{{ t('pages.literature.metrics.likes') }}</dt>
                <dd class="mt-1 truncate text-sm font-semibold tabular-nums">{{ activeBook.likes }}</dd>
              </div>
            </dl>

            <div class="literature-feature__footer">
              <NuxtLink :to="detailHref" data-testid="literature-carousel-read" class="literature-feature__read text-sm font-medium">
                {{ t('pages.literature.shelves.popular.viewWork') }}
                <UIcon name="i-lucide-arrow-right" class="size-4 shrink-0" />
                <md-ripple />
              </NuxtLink>
              <div v-if="books.length > 1" class="literature-feature__navigation">
                <span data-testid="literature-carousel-position" class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true">{{ String(activeIndex + 1).padStart(2, '0') }} / {{ String(books.length).padStart(2, '0') }}</span>
                <button type="button" data-testid="literature-carousel-previous" class="literature-feature__arrow" :aria-label="t('pages.literature.shelves.popular.previous')" @click="move(-1)">
                  <UIcon name="i-lucide-chevron-left" class="size-5" />
                  <md-ripple />
                </button>
                <button type="button" data-testid="literature-carousel-next" class="literature-feature__arrow" :aria-label="t('pages.literature.shelves.popular.next')" @click="move(1)">
                  <UIcon name="i-lucide-chevron-right" class="size-5" />
                  <md-ripple />
                </button>
              </div>
            </div>
          </template>
        </div>
      </article>

      <aside v-if="loading || books.length > 1" class="literature-feature__ranking">
        <template v-if="loading">
          <div data-testid="literature-popular-skeleton-heading" class="ef-shimmer mb-4 h-5 w-2/5 rounded" aria-hidden="true" />
          <div class="literature-feature__rank-list" aria-hidden="true">
            <div v-for="index in 6" :key="index" data-testid="literature-popular-skeleton-rank" class="literature-feature__rank ef-shimmer" />
          </div>
        </template>
        <template v-else>
          <h3 class="mb-4 flex items-center gap-2 text-sm font-semibold">
            <UIcon name="i-lucide-trending-up" class="size-4 text-[var(--md-sys-color-primary)]" />
            {{ t('pages.literature.shelves.popular.ranking') }}
          </h3>
          <ol data-testid="literature-carousel-rank-list" class="literature-feature__rank-list">
            <li v-for="(book, index) in books" :key="book.id">
              <button
                type="button"
                data-testid="literature-carousel-rank"
                class="literature-feature__rank"
                :aria-pressed="index === activeIndex"
                :aria-label="t('pages.literature.shelves.popular.selectBook', { title: book.title })"
                @click="selectBook(index)"
              >
                <span class="literature-feature__rank-number text-xs font-semibold tabular-nums">{{ String(index + 1).padStart(2, '0') }}</span>
                <span class="min-w-0">
                  <span class="line-clamp-1 break-words text-sm font-semibold">{{ book.title }}</span>
                  <span class="mt-1 block truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ [book.author, book.words].filter(Boolean).join(' · ') }}</span>
                </span>
                <md-ripple />
              </button>
            </li>
          </ol>
        </template>
      </aside>
    </div>
  </section>
</template>

<style src="../../../assets/css/literature-feature-carousel.css" />
