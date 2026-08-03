<script setup lang="ts">
/**
 * 音乐曲目骨架：贴近 [MusicTrackCard](../cards/MusicTrackCard.vue) 的紧凑列表行——
 * 排名 + 封面方块 + 标题/艺术家两段 + 时长。
 */
withDefaults(defineProps<{ showRank?: boolean }>(), { showRank: true })
</script>

<template>
  <div
    data-testid="music-track-skeleton"
    class="flex min-h-[4.5rem] items-center gap-3 rounded-[var(--md-sys-shape-extra-large)] px-3 py-2"
    aria-hidden="true"
  >
    <div v-if="showRank" class="h-3 w-7 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
    <div class="size-14 shrink-0 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
    <div class="min-w-0 flex-1 space-y-1.5">
      <div class="h-3 w-2/5 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      <div class="h-2.5 w-1/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
    </div>
    <div class="h-3 w-10 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
  </div>
</template>
