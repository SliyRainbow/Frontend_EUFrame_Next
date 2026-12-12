<script setup lang="ts">
import ContentCardSummary from '../common/ContentCardSummary.vue'

withDefaults(defineProps<{
  plain?: boolean
  hasSummary?: boolean
  hasTags?: boolean
}>(), {
  plain: false,
  hasSummary: true,
  hasTags: true
})

/** 音乐作品卡骨架屏：对齐 [MusicMiniCard](../cards/MusicMiniCard.vue) 的唱片头舱及底部信息区。 */
</script>

<template>
  <div
    data-testid="music-mini-card-skeleton"
    class="music-mini-card flex min-w-0 flex-col gap-2 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)] p-2 sm:p-2.5"
    aria-hidden="true"
  >
    <template v-if="plain">
      <div
        data-testid="music-mini-card-skeleton-thumb"
        class="music-mini-card__capsule shrink-0 bg-[var(--ef-content-card-media)]"
      >
        <div class="music-mini-card__disc-unit">
          <div
            data-testid="music-mini-card-skeleton-cover"
            class="music-mini-card__cover ef-shimmer aspect-square rounded-[var(--md-sys-shape-extra-large)]"
          />
          <div class="music-mini-card__vinyl opacity-30" />
        </div>
        <div class="music-mini-card__track-head">
          <div class="ef-shimmer h-4 w-11/12 rounded-[var(--md-sys-shape-extra-large)]" />
          <div class="ef-shimmer h-4 w-3/5 rounded-[var(--md-sys-shape-extra-large)]" />
        </div>
      </div>
      <div class="flex min-w-0 flex-1 flex-col gap-1.5 px-1.5 pb-1 pt-0.5">
        <ContentCardSummary v-if="hasSummary" loading data-testid="music-mini-card-skeleton-summary" />
        <div v-if="hasTags" data-testid="music-mini-card-skeleton-tags" class="ef-shimmer mt-1.5 h-6 w-2/3 rounded-[var(--md-sys-shape-extra-large)]" />
        <div data-testid="music-mini-card-skeleton-meta" class="ef-shimmer mt-auto h-5 w-full rounded-[var(--md-sys-shape-extra-large)]" />
      </div>
    </template>
    <template v-else>
      <div
        data-testid="music-mini-card-skeleton-thumb"
        class="music-mini-card__capsule shrink-0 bg-[var(--ef-content-card-media)]"
      >
        <div class="music-mini-card__disc-unit">
          <div data-testid="music-mini-card-skeleton-cover" class="music-mini-card__cover ef-shimmer aspect-square" />
          <div class="music-mini-card__vinyl opacity-30" />
        </div>
        <div class="music-mini-card__track-head">
          <div class="ef-shimmer h-4 w-11/12 rounded-full" />
          <div class="ef-shimmer h-4 w-3/5 rounded-full" />
        </div>
      </div>
      <div class="flex min-w-0 flex-col gap-1.5 px-1.5 pb-1 pt-0.5">
        <ContentCardSummary v-if="hasSummary" loading data-testid="music-mini-card-skeleton-summary" />
        <div v-if="hasTags" class="ef-shimmer mt-1.5 h-6 w-2/3 rounded-full" />
        <div class="mt-auto flex items-center gap-2 pt-0.5">
          <div class="ef-shimmer size-5 shrink-0 rounded-full" />
          <div class="ef-shimmer h-3 w-16 rounded-full" />
          <div class="ef-shimmer ml-auto h-3 w-12 rounded-full" />
        </div>
      </div>
    </template>
  </div>
</template>

<style src="../../../assets/css/music-mini-card.css" />
