<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import IconButton from '../../ui/IconButton.vue'
import CarouselPagination from '../common/CarouselPagination.vue'
import { useReducedMotion } from '../../../composables/ui/useReducedMotion'
import ActionLink from '../../ui/ActionLink.vue'
import type { LiteratureBookData } from '../../../types/content'
import ContentCardTags from '../common/ContentCardTags.vue'
import LiteratureCoverDeck from './LiteratureCoverDeck.vue'
import ContentPublisherAvatar from '../common/ContentPublisherAvatar.vue'
import { useCarouselSwipe } from '../../../composables/ui/useCarouselSwipe'
import { useCarouselAutoplay } from '../../../composables/ui/useCarouselAutoplay'
import { safeImageUrl } from '../../../utils/safeUrl'
import { vImageFailure } from '../../../utils/imageFailure'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'
import CarouselProgress from '../common/CarouselProgress.vue'
import ContentMetricGrid from '../common/ContentMetricGrid.vue'

const props = withDefaults(defineProps<{ items: LiteratureBookData[], loading?: boolean }>(), { loading: false })
const { t } = useI18n()
const activeIndex = ref(0)
const hovered = ref(false)
const focused = ref(false)
const tagsOpen = ref(false)
const reducedMotion = useReducedMotion()
const failedChoiceCovers = ref(new Set<string>())
function markChoiceCoverFailed(source: string) {
  failedChoiceCovers.value.add(source)
}
const direction = ref(1)
const books = computed(() => props.items.slice(0, 6))
const activeBook = computed(() => books.value[activeIndex.value] ?? null)
const { interacting, handlers: swipeHandlers } = useCarouselSwipe({ enabled: () => !props.loading && books.value.length > 1, onSwipe: move })
const detailHref = computed(() => `/literature/${encodeURIComponent(activeBook.value?.id ?? '')}`)
const { progress: autoplayProgress, reset: resetAutoplay, userPaused: autoplayPaused, togglePause: toggleAutoplayPause } = useCarouselAutoplay({
  intervalMs: 8000,
  enabled: () => !props.loading && books.value.length > 1 && !reducedMotion.value,
  paused: () => interacting.value || hovered.value || focused.value || tagsOpen.value,
  onAdvance: () => move(1)
})

function selectBook(index: number) {
  if (props.loading || index < 0 || index >= books.value.length) return
  const distance = (index - activeIndex.value + books.value.length) % books.value.length
  if (distance) direction.value = distance <= books.value.length / 2 ? 1 : -1
  activeIndex.value = index
  tagsOpen.value = false
  resetAutoplay()
}

function move(direction: -1 | 1) {
  if (books.value.length > 1) selectBook((activeIndex.value + direction + books.value.length) % books.value.length)
}

function onFocusOut(event: FocusEvent) {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) focused.value = false
}

watch(() => books.value.map(book => book.id), (ids, previous) => {
  const id = previous?.[activeIndex.value]
  activeIndex.value = Math.max(0, ids.indexOf(id ?? ''))
  resetAutoplay()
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
    @pointerenter="hovered = $event.pointerType === 'mouse'"
    @pointerleave="hovered = false"
    @pointerdown.capture="focused = false; hovered = $event.pointerType === 'mouse' && hovered"
    @focusin="focused = ($event.target as HTMLElement).matches(':focus-visible')"
    @keydown.capture="focused = true"
    @focusout="onFocusOut"
    @keydown.left.prevent="move(-1)"
    @keydown.right.prevent="move(1)"
  >
    <div class="literature-feature__layout" :class="{ 'has-sidebar': loading || books.length > 1 }">
      <article data-testid="literature-carousel-content" class="literature-feature__content">
        <div v-bind="swipeHandlers" class="literature-feature__media ui-carousel-swipe">
          <LiteratureCoverDeck :items="books" :active-index="activeIndex" :loading="loading" @select="selectBook" />
        </div>

        <div class="literature-feature__details">
          <template v-if="loading">
            <div class="flex flex-col gap-3" aria-hidden="true">
              <div data-testid="literature-popular-skeleton-title" class="literature-feature__title-skeleton ef-shimmer w-3/4 rounded-[var(--md-sys-shape-large)] text-xl leading-snug sm:text-2xl" />
              <div class="flex items-center gap-1.5">
                <span class="ef-shimmer size-6 rounded-full" /><span class="ef-shimmer h-4 w-1/3 rounded" />
              </div>
              <div data-testid="literature-popular-skeleton-summary" class="literature-feature__summary ef-shimmer w-full rounded-[var(--md-sys-shape-large)]" />
              <div class="literature-feature__tags ef-shimmer h-6 w-2/3 rounded-full" />
            </div>
            <ContentMetricGrid data-testid="literature-popular-skeleton-metrics" class="literature-feature__metrics" aria-hidden="true">
              <div v-for="index in 4" :key="index" class="literature-feature__metric ef-shimmer h-14" />
            </ContentMetricGrid>
            <div class="literature-feature__footer" aria-hidden="true">
              <div class="ui-carousel-action ef-shimmer h-10 w-28 rounded-full" />
              <div class="literature-feature__navigation ui-carousel-controls">
                <span class="literature-feature__compact-progress ef-shimmer" /><div class="ef-shimmer h-10 w-20 rounded-full" />
              </div>
            </div>
          </template>
          <template v-else-if="activeBook">
            <div :key="activeBook.id" class="literature-feature__story flex min-w-0 flex-col gap-3">
              <div aria-live="polite" aria-atomic="true">
                <NuxtLink :to="detailHref" :title="activeBook.title" class="literature-feature__title-link hover:text-[var(--md-sys-color-primary)]">
                  <h2 data-testid="literature-carousel-title" class="literature-feature__title truncate text-xl font-bold leading-snug sm:text-2xl">{{ activeBook.title }}</h2>
                </NuxtLink>
              </div>
              <p data-testid="literature-carousel-publisher" class="flex min-w-0 items-center gap-1.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                <ContentPublisherAvatar :src="activeBook.avatarUrl" loading="eager" />
                <span class="truncate font-medium">{{ activeBook.author }}</span>
              </p>
              <p v-if="activeBook.editorRecommendation?.trim()" data-testid="literature-carousel-summary" class="literature-feature__summary line-clamp-2 break-words text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">
                {{ activeBook.editorRecommendation.trim() }}
              </p>
              <ContentCardTags :key="activeBook.id" class="literature-feature__tags" :tags="activeBook.tags" @open-change="tagsOpen = $event" />
            </div>

            <ContentMetricGrid :key="`metrics-${activeBook.id}`" data-testid="literature-carousel-metrics" class="literature-feature__metrics literature-feature__metrics--animated">
              <div class="literature-feature__metric">
                <dt class="flex items-center gap-1.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  <UIcon name="i-lucide-file-text" class="size-3.5 shrink-0" />{{ t('pages.literature.metrics.words') }}
                </dt>
                <dd class="mt-1 truncate text-sm font-semibold">
                  {{ activeBook.words || '—' }}
                </dd>
              </div>
              <div class="literature-feature__metric">
                <dt class="flex items-center gap-1.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  <UIcon name="i-lucide-clock-3" class="size-3.5 shrink-0" />{{ t('pages.literature.metrics.readingTime') }}
                </dt>
                <dd class="mt-1 truncate text-sm font-semibold">
                  {{ activeBook.readingMinutes > 0 ? t('pages.literature.readingMinutes', { count: activeBook.readingMinutes }) : '—' }}
                </dd>
              </div>
              <div class="literature-feature__metric">
                <dt class="flex items-center gap-1.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  <UIcon name="i-lucide-eye" class="size-3.5 shrink-0" />{{ t('pages.literature.metrics.views') }}
                </dt>
                <dd class="mt-1 truncate text-sm font-semibold tabular-nums">
                  {{ activeBook.views }}
                </dd>
              </div>
              <div class="literature-feature__metric">
                <dt class="flex items-center gap-1.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  <UIcon name="i-lucide-heart" class="size-3.5 shrink-0" />{{ t('pages.literature.metrics.likes') }}
                </dt>
                <dd class="mt-1 truncate text-sm font-semibold tabular-nums">
                  {{ activeBook.likes }}
                </dd>
              </div>
            </ContentMetricGrid>

            <div class="literature-feature__footer">
              <ActionLink :to="detailHref" class="ui-carousel-action" data-testid="literature-carousel-read" icon="i-lucide-book-open-text">
                {{ t('pages.literature.shelves.popular.viewWork') }}
              </ActionLink>
              <div v-if="books.length > 1" class="literature-feature__navigation ui-carousel-controls">
                <span class="literature-feature__compact-progress" aria-hidden="true"><CarouselProgress :progress="autoplayProgress" /></span>
                <CarouselPagination :show-indicators="false" :label="t('pages.literature.shelves.popular.covers')" :autoplay-paused="autoplayPaused" :show-pause-toggle="!loading && books.length > 1 && !reducedMotion" @toggle-pause="toggleAutoplayPause">
                  <template #previous>
                    <IconButton data-testid="literature-carousel-previous" :label="t('pages.literature.shelves.popular.previous')" icon="i-lucide-chevron-left" @click="move(-1)" />
                  </template>
                  <template #next>
                    <IconButton data-testid="literature-carousel-next" :label="t('pages.literature.shelves.popular.next')" icon="i-lucide-chevron-right" @click="move(1)" />
                  </template>
                </CarouselPagination>
              </div>
            </div>
          </template>
        </div>
      </article>

      <aside v-if="loading || books.length > 1" class="literature-feature__sidebar" :aria-label="t('pages.literature.shelves.popular.covers')">
        <template v-if="loading">
          <div class="literature-feature__choices" aria-hidden="true">
            <div v-for="index in 6" :key="index" data-testid="literature-popular-skeleton-choice" class="literature-feature__choice ef-shimmer" />
          </div>
        </template>
        <template v-else>
          <ol data-testid="literature-carousel-choices" class="literature-feature__choices">
            <li v-for="(book, index) in books" :key="book.id">
              <button
                type="button"
                data-testid="literature-carousel-choice"
                class="literature-feature__choice"
                :aria-pressed="index === activeIndex"
                :aria-label="t('pages.literature.shelves.popular.selectBook', { title: book.title })"
                @click="selectBook(index)"
              >
                <CarouselProgress v-if="index === activeIndex" :progress="autoplayProgress" class="literature-feature__choice-progress" />
                <span class="literature-feature__choice-cover">
                  <img v-if="safeImageUrl(book.coverUrl) && !failedChoiceCovers.has(safeImageUrl(book.coverUrl))" v-image-failure="markChoiceCoverFailed" :src="safeImageUrl(book.coverUrl)" alt="" loading="lazy">
                  <ContentCoverPlaceholder v-else kind="literature" :title="book.title" />
                </span>
                <span class="literature-feature__choice-text min-w-0">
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
