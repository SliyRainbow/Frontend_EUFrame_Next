<script setup lang="ts">
/**
 * 评论列表项骨架：用户评论 tab 用——头像/昵称占位 + 评论正文 2 行 + 关联资源缩略。
 * 跟 [SocialCardSkeleton] 不同：评论项更紧凑，没有顶部 header + 缩略图九宫格的尺寸。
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
