<script setup lang="ts">
import ContentCardSummary from '../common/ContentCardSummary.vue'

withDefaults(defineProps<{
  plain?: boolean
  hasSummary?: boolean
  hasTags?: boolean
  titleWidthClass?: string
  tagsWidthClass?: string
}>(), {
  plain: false,
  hasSummary: true,
  hasTags: true,
  titleWidthClass: 'w-full',
  tagsWidthClass: 'w-1/2'
})

/**
 * 视频作品卡骨架屏：对齐 [VideoCard](../cards/VideoCard.vue) 的 16:9 封面画框、播放与时长占位标识、
 * 单行标题、按需双行简介、按需标签及底部作者统计信息结构。
 */
</script>

<template>
  <div data-testid="video-card-skeleton" class="flex flex-col gap-2 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)]" aria-hidden="true">
    <template v-if="plain">
      <div data-testid="video-card-skeleton-media" class="ef-shimmer aspect-video w-full rounded-[var(--md-sys-shape-extra-large)]" />
      <div class="flex min-w-0 flex-1 flex-col gap-1.5 px-4 pb-4 pt-2">
        <div data-testid="video-card-skeleton-title" class="ef-shimmer h-5 rounded-[var(--md-sys-shape-extra-large)]" :class="titleWidthClass" />
        <ContentCardSummary v-if="hasSummary" loading data-testid="video-card-skeleton-summary" />
        <div v-if="hasTags" data-testid="video-card-skeleton-tags" class="ef-shimmer mt-1.5 h-6 rounded-[var(--md-sys-shape-extra-large)]" :class="tagsWidthClass" />
        <div data-testid="video-card-skeleton-meta" class="ef-shimmer mt-auto h-5 w-full rounded-[var(--md-sys-shape-extra-large)]" />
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
        <div data-testid="video-card-skeleton-title" class="ef-shimmer h-5 rounded" :class="titleWidthClass" />
        <ContentCardSummary v-if="hasSummary" loading data-testid="video-card-skeleton-summary" />
        <div v-if="hasTags" data-testid="video-card-skeleton-tags" class="ef-shimmer mt-1.5 h-6 rounded-full" :class="tagsWidthClass" />
        <div data-testid="video-card-skeleton-meta" class="flex items-center gap-1.5 pt-1">
          <div class="ef-shimmer size-5 shrink-0 rounded-full" />
          <div class="ef-shimmer h-2.5 min-w-0 flex-1 rounded-full" />
          <div class="ef-shimmer ml-auto h-2.5 w-10 rounded-full" />
        </div>
      </div>
    </template>
  </div>
</template>
