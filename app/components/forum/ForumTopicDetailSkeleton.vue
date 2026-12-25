<script setup lang="ts">
/**
 * 帖子详情主列骨架：面包屑 + 标题 + 元信息条 + 正文卡（数行文本 + 图块），
 * 结构对齐 [id].vue 主列真实布局，避免加载完成后跳动。
 */
</script>

<template>
  <div data-testid="forum-topic-skeleton" class="space-y-4" aria-hidden="true">
    <div class="space-y-2.5">
      <div class="flex items-center gap-2">
        <div class="ef-shimmer h-[1.875rem] w-24 rounded-full" />
        <div class="ef-shimmer h-[1.875rem] w-28 rounded-full" />
      </div>
      <div class="ef-shimmer h-8 w-3/4 rounded-lg" />
      <div class="ef-shimmer h-4 w-1/2 rounded-full" />
    </div>
    <section class="rounded-[var(--md-sys-shape-extra-large)] bg-white p-5 sm:p-6 dark:bg-slate-900">
      <div class="space-y-3">
        <div class="ef-shimmer h-4 w-full rounded-full" />
        <div class="ef-shimmer h-4 w-11/12 rounded-full" />
        <div class="ef-shimmer h-4 w-4/5 rounded-full" />
        <div class="ef-shimmer h-40 rounded-xl" />
        <div class="ef-shimmer h-4 w-2/3 rounded-full" />
      </div>
    </section>
  </div>
</template>
