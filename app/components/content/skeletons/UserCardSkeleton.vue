<script setup lang="ts">
/**
 * 用户卡骨架：粉丝列表用——头像 + 昵称 + 简介几行灰条。
 * 跟 UserResultCard.vue 的形态对齐。
 */
</script>

<template>
  <article
    data-testid="user-card-skeleton"
    class="flex items-center gap-3 rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
    aria-hidden="true"
  >
    <div class="size-12 shrink-0 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
    <div class="min-w-0 flex-1 space-y-1.5">
      <div class="h-3.5 w-1/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      <div class="h-3 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
    </div>
  </article>
</template>
