<script setup lang="ts">
/**
 * 五类详情页共用的页头：标题，下面一行类型角标、发布日期、浏览与点赞。
 * 各类自己的补充信息（文学的字数、阅读时长、章节）放进 meta 插槽，接在点赞后面；有简介时排在最下面。
 * 加载中显示同样位置的骨架。测试标识按页面前缀生成（video-detail-title 等），各页沿用原有标识。
 */
import { onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useI18n } from '#imports'
import type { ContentArticleType } from '../../../features/content/model/content-article'
import type { ContentFact } from '../../../features/content/model/content-facts'
import ContentFeatureFacts from './ContentFeatureFacts.vue'

const props = withDefaults(defineProps<{
  testIdPrefix: string
  type: ContentArticleType
  title?: string
  publishedAt?: string
  views?: string
  likes?: string
  summary?: string
  loading?: boolean
  facts?: ContentFact[]
}>(), {
  title: '',
  publishedAt: '',
  views: '',
  likes: '',
  summary: '',
  loading: false,
  facts: () => []
})

const { t } = useI18n()
const titleId = `content-title-${useId()}`
const titleRow = ref<HTMLElement | null>(null)
const titleMeasure = ref<HTMLElement | null>(null)
const expanded = ref(false)
const canExpand = ref(false)
let resizeObserver: ResizeObserver | undefined

function measureTitle() {
  const width = titleRow.value?.clientWidth ?? 0
  if (!width || !titleMeasure.value) return
  // 按整行宽度判断，避免按钮占位或展开换行反过来改变溢出判定。
  canExpand.value = titleMeasure.value.getBoundingClientRect().width > width + 1
  if (!canExpand.value) expanded.value = false
}

function observeTitle() {
  resizeObserver?.disconnect()
  if (titleRow.value) resizeObserver?.observe(titleRow.value)
  if (titleMeasure.value) resizeObserver?.observe(titleMeasure.value)
  measureTitle()
}

onMounted(() => {
  if (typeof ResizeObserver !== 'undefined') resizeObserver = new ResizeObserver(measureTitle)
  else window.addEventListener('resize', measureTitle)
  observeTitle()
})

// 骨架切换后重新观察；文字测量节点也能捕捉字体加载带来的宽度变化。
watch([titleRow, titleMeasure], observeTitle, { flush: 'post' })
watch(() => [props.title, props.loading], () => {
  expanded.value = false
  measureTitle()
}, { flush: 'post' })

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  window.removeEventListener('resize', measureTitle)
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
    <div ref="titleRow" :data-testid="`${testIdPrefix}-title-row`" class="relative flex min-w-0 items-start gap-2 text-[1.75rem] font-extrabold leading-tight text-slate-950 dark:text-slate-100">
      <h1
        :id="titleId"
        :data-testid="`${testIdPrefix}-title`"
        class="min-w-0 flex-1"
        :class="expanded ? 'whitespace-normal [overflow-wrap:anywhere]' : 'truncate'"
      >
        {{ title }}
      </h1>
      <button
        v-if="canExpand"
        type="button"
        :data-testid="`${testIdPrefix}-title-toggle`"
        :aria-expanded="expanded"
        :aria-controls="titleId"
        :aria-label="t(expanded ? 'contentMeta.collapseTitle' : 'contentMeta.expandTitle')"
        :title="t(expanded ? 'contentMeta.collapseTitle' : 'contentMeta.expandTitle')"
        class="relative inline-flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)]"
        @click="expanded = !expanded"
      >
        <md-ripple />
        <UIcon name="i-mdi-chevron-down" class="size-6" :class="{ 'rotate-180': expanded }" aria-hidden="true" />
      </button>
      <div aria-hidden="true" class="pointer-events-none invisible absolute inset-0 overflow-hidden">
        <span ref="titleMeasure" class="block w-max whitespace-nowrap">{{ title }}</span>
      </div>
    </div>
    <div :data-testid="`${testIdPrefix}-metadata`" class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-slate-500 dark:text-slate-400">
      <span class="rounded bg-blue-50 px-2.5 py-1 text-[0.6875rem] font-bold text-blue-600 dark:bg-blue-950/50 dark:text-blue-300">{{ type }}</span>
      <time v-if="publishedAt">{{ publishedAt }}</time>
      <span v-if="views" class="inline-flex items-center gap-1"><UIcon name="i-lucide-eye" class="size-4" />{{ views }}</span>
      <span v-if="likes" class="inline-flex items-center gap-1"><UIcon name="i-lucide-thumbs-up" class="size-4" />{{ likes }}</span>
      <slot name="meta" />
      <ContentFeatureFacts :facts="facts" />
    </div>
    <p v-if="summary" :data-testid="`${testIdPrefix}-summary`" class="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
      {{ summary }}
    </p>
  </header>
</template>
