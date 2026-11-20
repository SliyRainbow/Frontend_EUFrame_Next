<script setup lang="ts">
import ContentCardSummary from '../common/ContentCardSummary.vue'
</script>

<template>
  <div data-testid="music-mini-card-skeleton" class="flex min-w-0 flex-col gap-2 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)]" aria-hidden="true">
    <div class="ef-shimmer aspect-square w-full" />
    <div class="flex min-w-0 flex-col gap-1.5 px-4 pb-4 pt-2">
      <div class="ef-shimmer h-5 w-full rounded" />
      <ContentCardSummary loading data-testid="music-mini-card-skeleton-summary" />
      <div class="ef-shimmer h-6 w-2/3 rounded-full" />
      <div class="ef-shimmer h-5 w-full rounded" />
    </div>
  </div>
</template>
