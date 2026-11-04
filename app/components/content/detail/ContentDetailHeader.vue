<script setup lang="ts">
/**
 * 五类详情页共用的页头：标题，下面一行类型角标、发布日期、浏览与点赞。
 * 各类自己的补充信息（文学的字数、阅读时长、章节）放进 meta 插槽，接在点赞后面；有简介时排在最下面。
 * 加载中显示同样位置的骨架。测试标识按页面前缀生成（video-detail-title 等），各页沿用原有标识。
 */
import type { ContentArticleType } from '../../../features/content/model/content-article'

withDefaults(defineProps<{
  testIdPrefix: string
  type: ContentArticleType
  title?: string
  publishedAt?: string
  views?: string
  likes?: string
  summary?: string
  loading?: boolean
}>(), {
  title: '',
  publishedAt: '',
  views: '',
  likes: '',
  summary: '',
  loading: false
})
</script>

<template>
  <header v-if="loading" :data-testid="`${testIdPrefix}-title-skeleton`" class="space-y-3" aria-hidden="true">
    <div class="h-7 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
    <div class="flex gap-2">
      <div class="h-4 w-12 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      <div class="h-4 w-20 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      <div class="h-4 w-16 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
    </div>
  </header>

  <header v-else :data-testid="`${testIdPrefix}-header`" class="space-y-3">
    <h1 :data-testid="`${testIdPrefix}-title`" class="break-words text-[1.75rem] font-extrabold leading-tight text-slate-950 dark:text-slate-100">
      {{ title }}
    </h1>
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-slate-500 dark:text-slate-400">
      <span class="rounded bg-blue-50 px-2.5 py-1 text-[0.6875rem] font-bold text-blue-600 dark:bg-blue-950/50 dark:text-blue-300">{{ type }}</span>
      <time v-if="publishedAt">{{ publishedAt }}</time>
      <span v-if="views" class="inline-flex items-center gap-1"><UIcon name="i-lucide-eye" class="size-4" />{{ views }}</span>
      <span v-if="likes" class="inline-flex items-center gap-1"><UIcon name="i-lucide-thumbs-up" class="size-4" />{{ likes }}</span>
      <slot name="meta" />
    </div>
    <p v-if="summary" :data-testid="`${testIdPrefix}-summary`" class="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
      {{ summary }}
    </p>
  </header>
</template>
