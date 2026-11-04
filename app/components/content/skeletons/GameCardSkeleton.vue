<script setup lang="ts">
/**
 * 游戏卡骨架：贴近 [GameCard](../cards/GameCard.vue) 的瀑布流形态。
 * 封面 + 简介两段灰条 + tag 行 + meta 行，让骨架"长得像卡"。
 */
defineProps<{ ratio?: '16:9' | '1:1' | '4:5' }>()
</script>

<template>
  <div
    class="mb-3 break-inside-avoid overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)]"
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
      class="space-y-2 p-3"
    >
      <div class="ef-shimmer h-3 w-4/5 rounded-full" />
      <div class="ef-shimmer h-2.5 w-full rounded-full" />
      <div class="flex items-center gap-1.5 pt-1">
        <div class="ef-shimmer h-3.5 w-10 rounded-md" />
        <div class="ef-shimmer h-3.5 w-12 rounded-md" />
        <div class="ef-shimmer h-3.5 w-8 rounded-md" />
      </div>
      <div class="flex items-center gap-2 pt-1">
        <div class="ef-shimmer h-2.5 w-12 rounded-full" />
        <div class="ef-shimmer ml-auto h-2.5 w-8 rounded-full" />
        <div class="ef-shimmer h-2.5 w-8 rounded-full" />
      </div>
    </div>
  </div>
</template>
