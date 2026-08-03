<script setup lang="ts">
/**
 * 阅读卡骨架：贴近 [ReadingCard](../cards/ReadingCard.vue) 的书架形态——
 * 3:4 封面 + 模拟书脊 + 标题/摘要/meta 三段灰条 + tag 行。
 * 封面里加一根书脊条让骨架一眼能识别成"书"，与视频/视觉卡的方块拉开形态差。
 */
</script>

<template>
  <article
    data-testid="reading-card-skeleton"
    class="flex flex-col gap-2 rounded-[var(--md-sys-shape-extra-large)] bg-white p-2 ring-1 ring-slate-100 dark:bg-slate-900 dark:ring-slate-800"
    aria-hidden="true"
  >
    <div class="ef-shimmer relative aspect-[3/4] w-full overflow-hidden rounded-lg">
      <div class="absolute inset-y-0 left-0 w-2 bg-slate-300/70 dark:bg-slate-700/70" />
    </div>
    <div class="flex min-w-0 flex-col gap-1.5 px-1 pt-1">
      <div class="ef-shimmer h-3 w-4/5 rounded-full" />
      <div class="ef-shimmer h-2.5 w-full rounded-full" />
      <div class="ef-shimmer h-2.5 w-2/3 rounded-full" />
      <div class="flex items-center gap-1.5 pt-1">
        <div class="ef-shimmer h-3.5 w-10 rounded-full" />
        <div class="ef-shimmer h-3.5 w-8 rounded-full" />
      </div>
    </div>
  </article>
</template>
