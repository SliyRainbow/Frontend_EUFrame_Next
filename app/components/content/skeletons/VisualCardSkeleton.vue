<script setup lang="ts">
/**
 * 视觉/图集卡骨架：贴近 [VisualCard](../cards/VisualCard.vue) 的瀑布流形态。
 * - ratio 控制封面比例（默认 1:1）。
 * - 比纯 animate-pulse 多两条短信息线 + 头像位 + meta 行，让骨架"长得像卡"，
 *   减少真实数据落地后的视觉跳变。
 * - mb-3 + break-inside-avoid 由 [HomeFeedCardSkeleton](./HomeFeedCardSkeleton.vue)
 *   外层提供，这里不重复。
 */
defineProps<{ ratio?: '16:9' | '1:1' | '4:5' }>()
</script>

<template>
  <article
    class="overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-white ring-1 ring-slate-100 dark:bg-slate-900 dark:ring-slate-800"
    aria-hidden="true"
  >
    <div
      :class="[
        'ef-shimmer w-full',
        ratio === '16:9' ? 'aspect-video' : ratio === '4:5' ? 'aspect-[4/5]' : 'aspect-square'
      ]"
    />
    <div class="space-y-2 p-3">
      <div class="ef-shimmer h-3 w-4/5 rounded-full" />
      <div class="ef-shimmer h-3 w-2/5 rounded-full" />
      <div class="flex items-center gap-2 pt-1">
        <div class="ef-shimmer size-5 shrink-0 rounded-full" />
        <div class="ef-shimmer h-2.5 w-16 rounded-full" />
        <div class="ef-shimmer ml-auto h-2.5 w-10 rounded-full" />
      </div>
    </div>
  </article>
</template>
