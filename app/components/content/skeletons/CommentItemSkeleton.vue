<script setup lang="ts">
/**
 * 个人主页评论卡片的 1:1 同构骨架屏（顶部发言者动作栏 + 正文 + 内嵌 92×60 富媒体作品卡）。
 */
</script>

<template>
  <div
    data-testid="comment-item-skeleton"
    class="flex h-full flex-col justify-between rounded-[24px] bg-[var(--md-sys-color-surface-container-lowest)] p-5 dark:bg-[var(--md-sys-color-surface-container-high)]"
    aria-hidden="true"
  >
    <div class="space-y-3">
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-2">
          <div class="ef-shimmer size-7 rounded-full" />
          <div class="ef-shimmer h-3.5 w-32 rounded-full" />
        </div>
        <div class="ef-shimmer h-3.5 w-16 rounded-full" />
      </div>
      <div class="space-y-2">
        <div class="ef-shimmer h-4 w-5/6 rounded-full" />
        <div class="ef-shimmer h-4 w-1/2 rounded-full" />
      </div>
    </div>

    <div class="mt-4 flex items-center gap-3.5 rounded-[18px] bg-[var(--md-sys-color-surface-container-low)] p-2.5 dark:bg-[var(--md-sys-color-surface-container)]">
      <div class="ef-shimmer h-[3.75rem] w-[5.75rem] shrink-0 rounded-[13px]" />
      <div class="min-w-0 flex-1 space-y-1.5">
        <div class="ef-shimmer h-3 w-20 rounded-md" />
        <div class="ef-shimmer h-3.5 w-3/4 rounded-full" />
        <div class="ef-shimmer h-3 w-1/2 rounded-full" />
      </div>
      <div class="ef-shimmer size-8 shrink-0 rounded-full" />
    </div>
  </div>
</template>
