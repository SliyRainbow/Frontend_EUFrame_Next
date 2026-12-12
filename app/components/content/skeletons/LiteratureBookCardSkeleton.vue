<script setup lang="ts">
import ContentCardSummary from '../common/ContentCardSummary.vue'

withDefaults(defineProps<{
  plain?: boolean
  hasSummary?: boolean
  hasFacts?: boolean
  hasTags?: boolean
}>(), {
  plain: false,
  hasSummary: true,
  hasFacts: false,
  hasTags: true
})

/** 文学卡片骨架与实际卡片共用按容器宽度切换的布局。 */
</script>

<template>
  <div
    data-testid="literature-book-card-skeleton"
    class="literature-book-card min-w-0 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)] p-3"
    aria-hidden="true"
  >
    <div class="literature-book-card__layout">
      <template v-if="plain">
        <div data-testid="literature-book-card-skeleton-cover" class="literature-book-card__cover ef-shimmer self-start rounded-[var(--md-sys-shape-extra-large)]" />
        <div class="flex min-w-0 flex-1 flex-col gap-1">
          <div data-testid="literature-book-card-skeleton-title" class="ef-shimmer h-5 w-3/5 rounded-[var(--md-sys-shape-extra-large)]" />
          <ContentCardSummary v-if="hasSummary" loading data-testid="literature-book-card-skeleton-summary" />
          <div v-if="hasFacts" data-testid="literature-book-card-skeleton-facts" class="ef-shimmer h-4 w-2/5 rounded-[var(--md-sys-shape-extra-large)]" />
          <div v-if="hasTags" data-testid="literature-book-card-skeleton-tags" class="ef-shimmer mt-1.5 h-6 w-1/2 rounded-[var(--md-sys-shape-extra-large)]" />
          <div data-testid="literature-book-card-skeleton-meta" class="ef-shimmer mt-auto h-5 w-4/5 rounded-[var(--md-sys-shape-extra-large)]" />
        </div>
      </template>
      <template v-else>
        <div class="literature-book-card__cover ef-shimmer self-start rounded-md" />
        <div class="flex min-w-0 flex-1 flex-col gap-1">
          <div class="ef-shimmer h-5 w-3/5 rounded-full" />
          <ContentCardSummary v-if="hasSummary" loading data-testid="literature-book-card-skeleton-summary" />
          <div v-if="hasFacts" class="ef-shimmer h-3 w-2/5 rounded-full" />
          <div v-if="hasTags" class="ef-shimmer mt-1.5 h-6 w-1/2 rounded-full" />
          <div class="mt-auto flex items-center gap-2">
            <div class="ef-shimmer h-2.5 w-12 rounded-full" />
            <div class="ef-shimmer h-2.5 w-10 rounded-full" />
            <div class="ef-shimmer ml-auto h-2.5 w-8 rounded-full" />
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<style src="../../../assets/css/literature-book-card.css" />
