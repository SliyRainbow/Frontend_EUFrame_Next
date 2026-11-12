<script setup lang="ts">
/**
 * 搜索、关注和粉丝列表共用的用户卡骨架，尺寸与 UserCard 一致。
 */
</script>

<template>
  <div
    data-testid="user-card-skeleton"
    class="flex h-full min-w-0 items-center gap-3 rounded-[var(--md-sys-shape-extra-large)] border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
    aria-hidden="true"
  >
    <div class="size-12 shrink-0 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
    <div class="min-w-0 flex-1 space-y-1.5">
      <div class="h-5 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      <div class="h-8 w-full animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
    </div>
    <div class="size-4 shrink-0 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
  </div>
</template>
