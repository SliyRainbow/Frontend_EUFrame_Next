<script setup lang="ts">
/**
 * 帖子流单行骨架：贴近 [ForumTopicItem](./ForumTopicItem.vue)——
 * 头像 + 标题/摘要/元信息三行 + 右侧统计列（回复气泡/浏览量），避免加载完成后跳动。
 */
</script>

<template>
  <div
    data-testid="forum-topic-item-skeleton"
    class="flex gap-3 px-3 py-3.5"
    aria-hidden="true"
  >
    <div class="ef-shimmer size-10 shrink-0 rounded-full" />
    <div class="min-w-0 flex-1 space-y-2 py-0.5">
      <div class="ef-shimmer h-4 w-2/3 rounded-full" />
      <div class="ef-shimmer h-3 w-1/2 rounded-full" />
      <div class="ef-shimmer h-3 w-1/3 rounded-full" />
    </div>
    <div class="hidden w-14 shrink-0 flex-col items-center justify-center gap-1.5 sm:flex">
      <div class="ef-shimmer h-6 w-9 rounded-full" />
      <div class="ef-shimmer h-3 w-8 rounded-full" />
    </div>
  </div>
</template>
