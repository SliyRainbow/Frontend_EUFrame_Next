<script setup lang="ts">
import type { GalleryCardData } from '../../../types/content'
import GalleryMiniCard from './GalleryMiniCard.vue'

/** 图库顶部推荐复用 GalleryMiniCard，使用封面角标展示名次。 */
defineProps<{
  items: GalleryCardData[]
  loading?: boolean
}>()
</script>

<template>
  <section data-testid="gallery-ranking-section" class="gallery-ranking">
    <div data-testid="gallery-ranking-scroll" class="gallery-ranking__items" tabindex="0">
      <template v-if="loading">
        <div v-for="index in 6" :key="index" class="min-w-0 snap-start" aria-hidden="true">
          <div class="ef-shimmer aspect-square rounded-[var(--md-sys-shape-large)]" />
          <div class="ef-shimmer mt-1.5 h-4 w-4/5 rounded" />
          <div class="ef-shimmer mt-1 h-4 w-3/5 rounded" />
        </div>
      </template>
      <template v-else>
        <GalleryMiniCard
          v-for="(item, index) in items.slice(0, 6)"
          :key="item.id"
          :data="item"
          :rank="index + 1"
          class="min-w-0 snap-start"
        />
      </template>
    </div>
  </section>
</template>

<style scoped>
.gallery-ranking { container: gallery-ranking / inline-size; }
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
@container gallery-ranking (min-width: 56rem) {
  .gallery-ranking__items { grid-auto-flow: row; grid-template-columns: repeat(6, minmax(0, 1fr)); }
}
</style>
