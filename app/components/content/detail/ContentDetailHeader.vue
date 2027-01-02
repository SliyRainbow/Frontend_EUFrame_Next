<script setup lang="ts">
/**
 * 五类详情页共用的标题栏，元信息仅包含类型、发布日期、浏览与点赞。
 * 业务资料由各分区的展示区域承载，加载占位保持相同布局。
 */
import { onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useI18n } from '#imports'
import type { ContentArticleType } from '../../../features/content/model/article'

const props = withDefaults(defineProps<{
  testIdPrefix: string
  type: ContentArticleType
  title?: string
  publishedAt?: string
  views?: string
  likes?: string
  loading?: boolean
}>(), {
  title: '',
  publishedAt: '',
  views: '',
  likes: '',
  loading: false
})

const { t } = useI18n()
const titleId = `content-title-${useId()}`
const titleRow = ref<HTMLElement | null>(null)
const titleMeasure = ref<HTMLElement | null>(null)
const expanded = ref(false)
const canExpand = ref(false)
let resizeObserver: ResizeObserver | undefined
let measureFrameId: number | null = null

function measureTitle() {
  const width = titleRow.value?.clientWidth ?? 0
  if (!width || !titleMeasure.value) return
  // 按整行宽度判断，避免按钮占位或展开换行反过来改变溢出判定。
  canExpand.value = titleMeasure.value.getBoundingClientRect().width > width + 1
  if (!canExpand.value) expanded.value = false
}

function cancelMeasureTitle() {
  if (measureFrameId !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(measureFrameId)
  }
  measureFrameId = null
}

function scheduleMeasureTitle() {
  if (typeof requestAnimationFrame !== 'function') {
    measureTitle()
    return
  }
  if (measureFrameId !== null) return
  measureFrameId = requestAnimationFrame(() => {
    measureFrameId = null
    measureTitle()
  })
}

function observeTitle() {
  resizeObserver?.disconnect()
  if (titleRow.value) resizeObserver?.observe(titleRow.value)
  if (titleMeasure.value) resizeObserver?.observe(titleMeasure.value)
  scheduleMeasureTitle()
}

onMounted(() => {
  if (typeof ResizeObserver !== 'undefined') resizeObserver = new ResizeObserver(scheduleMeasureTitle)
  else window.addEventListener('resize', scheduleMeasureTitle, { passive: true })
  observeTitle()
})

// 骨架切换后重新观察；文字测量节点也能捕捉字体加载带来的宽度变化。
watch([titleRow, titleMeasure], observeTitle, { flush: 'post' })
watch(() => [props.title, props.loading], () => {
  expanded.value = false
  scheduleMeasureTitle()
}, { flush: 'post' })

onBeforeUnmount(() => {
  cancelMeasureTitle()
  resizeObserver?.disconnect()
  window.removeEventListener('resize', scheduleMeasureTitle)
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
    </div>
  </header>
</template>
