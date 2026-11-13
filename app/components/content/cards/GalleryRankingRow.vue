<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import type { GalleryCardData } from '../../../types/content'
import GalleryMiniCard from './GalleryMiniCard.vue'

/** 图库顶部推荐复用 GalleryMiniCard，使用封面角标展示名次。 */
const props = defineProps<{
  items: GalleryCardData[]
  loading?: boolean
}>()
const { t } = useI18n()
const row = ref<HTMLElement | null>(null)
const canPrevious = ref(false)
const canNext = ref(false)
let observer: ResizeObserver | undefined
let motionQuery: MediaQueryList | undefined

function syncScroll() {
  const element = row.value
  if (!element) return
  canPrevious.value = element.scrollLeft > 1
  canNext.value = element.scrollLeft + element.clientWidth < element.scrollWidth - 1
}

function scroll(travel: -1 | 1) {
  const element = row.value
  if (!element) return
  const width = element.firstElementChild?.getBoundingClientRect().width ?? element.clientWidth
  const gap = Number.parseFloat(getComputedStyle(element).columnGap) || 0
  element.scrollBy({ left: travel * (width + gap), behavior: motionQuery?.matches ? 'auto' : 'smooth' })
}

watch([() => props.items, () => props.loading], async () => {
  await nextTick()
  syncScroll()
})
onMounted(() => {
  motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(syncScroll)
    if (row.value) observer.observe(row.value)
  }
  syncScroll()
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <section data-testid="gallery-ranking-section" class="gallery-ranking" :aria-label="t('pages.gallery.shelves.popular.title')" :aria-busy="Boolean(loading)">
    <div class="flex min-w-0 items-center justify-between gap-3">
      <div class="min-w-0">
        <h2 class="flex items-center gap-2 text-lg font-semibold text-[var(--md-sys-color-on-surface)]"><UIcon name="i-lucide-images" class="size-5 shrink-0 text-[var(--md-sys-color-primary)]" />{{ t('pages.gallery.shelves.popular.title') }}</h2>
        <p class="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.gallery.shelves.popular.subtitle') }}</p>
      </div>
      <div v-if="canPrevious || canNext" class="flex shrink-0 gap-1">
        <button type="button" data-testid="gallery-ranking-previous" class="gallery-ranking__arrow" :aria-label="t('pages.gallery.shelves.popular.previous')" :disabled="loading || !canPrevious" @click="scroll(-1)"><UIcon name="i-lucide-chevron-left" class="size-5" /><md-ripple /></button>
        <button type="button" data-testid="gallery-ranking-next" class="gallery-ranking__arrow" :aria-label="t('pages.gallery.shelves.popular.next')" :disabled="loading || !canNext" @click="scroll(1)"><UIcon name="i-lucide-chevron-right" class="size-5" /><md-ripple /></button>
      </div>
    </div>
    <div ref="row" data-testid="gallery-ranking-scroll" class="gallery-ranking__items" tabindex="0" :aria-label="t('pages.gallery.shelves.popular.title')" @scroll.passive="syncScroll">
      <template v-if="loading">
        <div v-for="index in 6" :key="index" class="md3-card flex min-w-0 snap-start flex-col gap-2 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)] p-2" aria-hidden="true">
          <div class="ef-shimmer aspect-square rounded-[var(--md-sys-shape-large)]" />
          <div class="flex flex-col gap-1"><div class="ef-shimmer h-8 w-4/5 rounded" /><div class="ef-shimmer h-4 w-3/5 rounded" /></div>
        </div>
      </template>
      <template v-else>
        <GalleryMiniCard
          v-for="(item, index) in items.slice(0, 6)"
          :key="item.id"
          :data="item"
          :rank="index + 1"
          class="gallery-ranking__entry min-w-0 snap-start"
          :style="{ '--gallery-order': index }"
        />
      </template>
    </div>
  </section>
</template>

<style scoped>
.gallery-ranking { --ef-content-card-surface: var(--md-sys-color-surface-container); --ef-content-card-media: var(--md-sys-color-surface-container-high); container: gallery-ranking / inline-size; display: grid; gap: 0.75rem; padding: 1rem; border-radius: var(--md-sys-shape-extra-large); background: var(--md-sys-color-surface-container-low); }
.gallery-ranking__items {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: clamp(9rem, 44cqw, 12rem);
  gap: 0.75rem;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
  padding-block: 0.25rem;
}
.gallery-ranking__items:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: -2px; }
.gallery-ranking__arrow { position: relative; display: grid; width: 2.5rem; height: 2.5rem; place-items: center; border-radius: var(--md-sys-shape-full); background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); cursor: pointer; transition: background-color 200ms ease, opacity 200ms ease; }
.gallery-ranking__arrow:hover:not(:disabled) { background: var(--md-sys-color-primary-container); }
.gallery-ranking__arrow:disabled { opacity: 0.38; cursor: default; }
.gallery-ranking__arrow:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.gallery-ranking__entry { animation: gallery-card-enter 450ms calc(var(--gallery-order, 0) * 40ms) var(--md-motion-emphasized-decelerate) both; }
@keyframes gallery-card-enter {
  from { opacity: 0; transform: translateY(0.5rem) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@container gallery-ranking (min-width: 56rem) {
  .gallery-ranking__items { grid-auto-flow: row; grid-template-columns: repeat(6, minmax(0, 1fr)); }
}
@media (prefers-reduced-motion: reduce) {
  .gallery-ranking__entry { animation: none; }
  .gallery-ranking__arrow { transition: none; }
}
</style>
