<script setup lang="ts">
/**
 * 社交动态骨架：贴近 [SocialCard](../cards/SocialCard.vue) 的形态——
 * 头像+用户/时间 → 标题+正文 → 缩略图行 → 互动数底栏。
 */
</script>

<template>
  <article
    data-testid="social-card-skeleton"
    class="space-y-3 rounded-[var(--md-sys-shape-extra-large)] border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
    aria-hidden="true"
  >
    <header class="flex items-center gap-3">
      <div class="size-8 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
      <div class="h-3 w-24 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
    </header>
    <div class="space-y-1.5">
      <div class="h-4 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      <div class="h-3 w-full animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      <div class="h-3 w-3/4 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
    </div>
    <div class="grid grid-cols-4 gap-2">
      <div class="aspect-square animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
      <div class="aspect-square animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
      <div class="aspect-square animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
      <div class="aspect-square animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
    </div>
    <footer class="flex gap-5">
      <div class="h-3 w-12 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      <div class="h-3 w-12 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      <div class="h-3 w-12 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
    </footer>
  </article>
</template>
