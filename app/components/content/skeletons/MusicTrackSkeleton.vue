<script setup lang="ts">
/**
 * 音乐曲目骨架：贴近 [MusicTrackCard](../cards/MusicTrackCard.vue) 的紧凑列表行——
 * 排名 + 封面方块 + 标题/艺术家两段 + 时长。
 */
</script>

<template>
  <div
    data-testid="music-track-skeleton"
    class="flex h-12 items-center gap-3 px-2"
    aria-hidden="true"
  >
    <div class="h-3 w-6 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
    <div class="size-10 shrink-0 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
    <div class="min-w-0 flex-1 space-y-1.5">
      <div class="h-3 w-2/5 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      <div class="h-2.5 w-1/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
    </div>
    <div class="h-3 w-10 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
  </div>
</template>
