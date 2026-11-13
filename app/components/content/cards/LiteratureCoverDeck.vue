<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { useI18n } from '#imports'
import type { LiteratureBookData } from '../../../types/content'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'

const props = withDefaults(defineProps<{ items: LiteratureBookData[]; activeIndex: number; loading?: boolean }>(), { loading: false })
const emit = defineEmits<{ select: [index: number] }>()
const { t } = useI18n()
const deck = ref<HTMLElement | null>(null)
const failedCovers = ref(new Set<string>())

async function select(index: number) {
  if (index < 0 || index >= props.items.length || index === props.activeIndex) return
  emit('select', index)
  await nextTick()
  deck.value?.querySelector<HTMLAnchorElement>('[data-testid="literature-carousel-frame"]')?.focus({ preventScroll: true })
}

function hasCover(book: LiteratureBookData) {
  const url = safeImageUrl(book.coverUrl)
  return Boolean(url && !failedCovers.value.has(url))
}

function depth(index: number) {
  return (index - props.activeIndex + props.items.length) % props.items.length
}
</script>

<template>
  <div ref="deck" class="literature-cover-deck" :class="{ 'is-single': !loading && items.length === 1 }" :aria-label="t('pages.literature.shelves.popular.covers')" role="group">
    <div class="literature-cover-deck__cards">
      <template v-if="loading">
        <div v-for="index in 6" :key="index" class="literature-cover-deck__card ef-shimmer" :class="{ 'is-open': index === 1 }" :style="{ '--depth': index - 1 }" :data-testid="index === 1 ? 'literature-popular-skeleton-cover' : undefined" aria-hidden="true" />
      </template>
      <template v-else>
        <div
          v-for="(book, index) in items"
          :key="book.id"
          class="literature-cover-deck__card"
          :class="{ 'is-open': index === activeIndex }"
          :style="{ '--depth': depth(index) }"
          data-testid="literature-cover-card"
          :data-expanded="index === activeIndex"
        >
          <img v-if="hasCover(book)" decoding="async" :data-testid="index === activeIndex ? 'literature-carousel-cover' : undefined" class="literature-cover-deck__image" :src="safeImageUrl(book.coverUrl)" alt="" draggable="false" :loading="index === activeIndex ? 'eager' : 'lazy'" @error="failedCovers.add(safeImageUrl(book.coverUrl))">
          <ContentCoverPlaceholder v-else kind="literature" :title="book.title" />
          <NuxtLink v-if="index === activeIndex" :to="`/literature/${encodeURIComponent(book.id)}`" :aria-label="book.title" data-testid="literature-carousel-frame" class="literature-cover-deck__hit">
            <md-ripple />
          </NuxtLink>
          <button v-else type="button" :aria-label="t('pages.literature.shelves.popular.selectBook', { title: book.title })" :aria-pressed="false" data-testid="literature-cover-select" class="literature-cover-deck__hit" @click="select(index)">
            <md-ripple />
          </button>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.literature-cover-deck {
  --open-limit: 10rem;
  --center-offset: 0.04;
  --rest-y: 0.1;
  container: cover-deck / inline-size;
  display: grid;
  width: 100%;
  height: 100%;
  align-items: center;
}

.literature-cover-deck.is-single { --center-offset: 0; --rest-y: 0; }

.literature-cover-deck__cards {
  --cover-width: min(var(--open-limit), calc(100cqw - 4rem));
  --cover-height: calc(var(--cover-width) * 4 / 3);
  position: relative;
  width: calc(100% - 2rem);
  height: calc(var(--cover-height) * 1.25);
  margin-inline: auto;
  /* 卡片独立投影并按层级叠放，后层露出的封面也能接收点击。 */
  perspective: 60rem;
}

.literature-cover-deck__card {
  --lift: 0rem;
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: calc(10 - var(--depth));
  width: var(--cover-width);
  height: var(--cover-height);
  overflow: hidden;
  border-radius: var(--md-sys-shape-large);
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface-variant);
  outline: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 50%, transparent);
  outline-offset: -1px;
  transform:
    translate(-50%, -50%)
    translate3d(
      calc(var(--cover-width) * (var(--depth) * 0.055 - var(--center-offset))),
      calc(var(--cover-height) * (var(--rest-y) - var(--depth) * 0.045) + var(--lift)),
      calc(var(--depth) * -2.5rem)
    )
    rotateY(calc(var(--depth) * -3deg))
    rotateZ(calc(var(--depth) * 1deg));
  transition: transform 650ms var(--md-motion-emphasized);
}

.literature-cover-deck__card::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  border-radius: inherit;
  background: var(--md-sys-color-surface);
  opacity: calc(var(--depth) * 0.035);
  transition: opacity 400ms var(--md-motion-emphasized);
}

.literature-cover-deck__card.is-open::after { opacity: 0; }
.literature-cover-deck__image { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.literature-cover-deck__hit { position: absolute; inset: 0; z-index: 1; border-radius: inherit; cursor: pointer; }
.literature-cover-deck__hit:focus-visible { outline: 3px solid var(--md-sys-color-primary); outline-offset: -3px; }
.literature-cover-deck__card:not(.is-open):focus-within { --lift: -0.375rem; }

@media (hover: hover) and (pointer: fine) {
  .literature-cover-deck__card:hover { --lift: -0.25rem; }
}

@container literature-feature (min-width: 40rem) {
  .literature-cover-deck { --open-limit: 14rem; }
}

@media (prefers-reduced-motion: reduce) {
  .literature-cover-deck__card,
  .literature-cover-deck__card::after { transition: none; }
  .literature-cover-deck__card:hover,
  .literature-cover-deck__card:not(.is-open):focus-within { --lift: 0rem; }
}
</style>
