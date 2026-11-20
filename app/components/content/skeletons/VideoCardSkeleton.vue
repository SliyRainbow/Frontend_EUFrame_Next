<script setup lang="ts">
import ContentCardSummary from '../common/ContentCardSummary.vue'
withDefaults(defineProps<{ plain?: boolean }>(), { plain: false })

/**
 * 视频卡骨架：贴近 [VideoCard](../cards/VideoCard.vue) 的真实形态——
 * 16:9 缩略 + 单行标题、两行简介 + 头像/作者信息行。封面里附一颗"播放按钮"占位 +
 * 右下时长徽章，让骨架更接近视频卡的实际识别度，而不是一面纯灰板。
 */
</script>

<template>
  <div data-testid="video-card-skeleton" class="flex flex-col gap-2 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)]" aria-hidden="true">
    <template v-if="plain">
      <div data-testid="video-card-skeleton-media" class="ef-shimmer aspect-video w-full rounded-[var(--md-sys-shape-extra-large)]" />
      <div class="flex min-w-0 flex-1 flex-col gap-1.5 px-4 pb-4 pt-2">
        <div data-testid="video-card-skeleton-title" class="ef-shimmer h-5 w-full rounded-[var(--md-sys-shape-extra-large)]" />
        <ContentCardSummary loading data-testid="video-card-skeleton-summary" />
        <div data-testid="video-card-skeleton-tags" class="ef-shimmer h-6 w-1/2 rounded-[var(--md-sys-shape-extra-large)]" />
        <div data-testid="video-card-skeleton-meta" class="ef-shimmer h-[29px] w-full rounded-[var(--md-sys-shape-extra-large)]" />
      </div>
    </template>
    <template v-else>
      <div data-testid="video-card-skeleton-media" class="ef-shimmer relative aspect-video w-full shrink-0 overflow-hidden rounded-md">
        <div class="absolute inset-0 grid place-items-center">
          <div class="grid size-9 place-items-center rounded-full bg-white/70 dark:bg-slate-900/60">
            <div class="size-0 border-y-[6px] border-l-[10px] border-y-transparent border-l-slate-300 dark:border-l-slate-600" />
          </div>
        </div>
        <div class="absolute bottom-1.5 right-1.5 h-3.5 w-9 rounded bg-slate-300/80 dark:bg-slate-700/80" />
      </div>
      <div class="flex min-w-0 flex-1 flex-col gap-1.5 px-4 pb-4 pt-2">
        <div data-testid="video-card-skeleton-title" class="ef-shimmer h-5 w-full rounded" />
        <ContentCardSummary loading data-testid="video-card-skeleton-summary" />
        <div data-testid="video-card-skeleton-tags" class="ef-shimmer h-6 w-1/2 rounded-full" />
        <div data-testid="video-card-skeleton-meta" class="flex items-center gap-1.5 border-t border-slate-100 pt-2 dark:border-slate-800">
          <div class="ef-shimmer size-5 shrink-0 rounded-full" />
          <div class="ef-shimmer h-2.5 min-w-0 flex-1 rounded-full" />
          <div class="ef-shimmer ml-auto h-2.5 w-10 rounded-full" />
        </div>
      </div>
    </template>
  </div>
</template>
