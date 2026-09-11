<script setup lang="ts">
/**
 * 版块信息卡骨架：贴近 [ForumBoardCard](./ForumBoardCard.vue)——
 * 图标 + 名称/简介两行 + 统计行/关注按钮，等高占位避免加载完成后列表下移。
 */
</script>

<template>
  <section
    data-testid="forum-board-card-skeleton"
    class="rounded-2xl border border-slate-100 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
    aria-hidden="true"
  >
    <div class="flex items-start gap-3">
      <div class="ef-shimmer size-11 shrink-0 rounded-xl" />
      <div class="min-w-0 flex-1 space-y-2 py-0.5">
        <div class="ef-shimmer h-4 w-1/3 rounded-full" />
        <div class="ef-shimmer h-3 w-2/3 rounded-full" />
      </div>
    </div>
    <div class="mt-3 flex items-center justify-between gap-2">
      <div class="ef-shimmer h-3 w-40 rounded-full" />
      <div class="ef-shimmer h-8 w-16 rounded-full" />
    </div>
  </section>
</template>
