<script setup lang="ts">
/**
 * 用户评论列表的骨架，保留头像、昵称、两行正文和关联资源缩略图的布局。
 */
</script>

<template>
  <article
    data-testid="comment-item-skeleton"
    class="flex gap-3 rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
    aria-hidden="true"
  >
    <div class="space-y-1.5 min-w-0 flex-1">
      <div class="h-3 w-1/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      <div class="h-3 w-full animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      <div class="h-3 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
    </div>
    <div class="size-16 shrink-0 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
  </article>
</template>
