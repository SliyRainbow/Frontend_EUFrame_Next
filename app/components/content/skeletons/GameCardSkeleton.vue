<script setup lang="ts">
import ContentCardSummary from '../common/ContentCardSummary.vue'
/**
 * 游戏卡骨架：贴近 [GameCard](../cards/GameCard.vue) 的瀑布流形态。
 * 封面 + 简介两段灰条 + tag 行 + meta 行，让骨架"长得像卡"。
 */
defineProps<{ ratio?: '16:9' | '1:1' | '4:5' }>()
</script>

<template>
  <div
    data-testid="game-card-skeleton"
    class="flex min-w-0 flex-col gap-2 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)]"
    aria-hidden="true"
  >
    <div
      :class="[
        'ef-shimmer w-full',
        ratio === '4:5' ? 'aspect-[4/5]' : ratio === '1:1' ? 'aspect-square' : 'aspect-video'
      ]"
    />
    <div
      v-if="ratio !== '4:5'"
      class="flex min-w-0 flex-1 flex-col gap-1.5 px-4 pb-4 pt-2"
    >
      <div class="ef-shimmer h-5 w-full rounded" />
      <ContentCardSummary loading data-testid="game-card-skeleton-summary" />
      <div class="ef-shimmer h-6 w-1/2 rounded-full" />
      <div class="flex items-center gap-1.5 border-t border-slate-100 pt-2 dark:border-slate-800">
        <div class="ef-shimmer size-5 shrink-0 rounded-full" />
        <div class="ef-shimmer h-2.5 min-w-0 flex-1 rounded-full" />
        <div class="ef-shimmer ml-auto h-2.5 w-10 rounded-full" />
      </div>
    </div>
  </div>
</template>
