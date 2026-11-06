<script setup lang="ts">
/**
 * 商品页的评价区：汇总（平均分、好评率）+ 带计数的筛选 + 评价列表 + 查看更多。
 *
 * <p>筛选 chip 上直接带条数（对齐京东："差评(1)"），数字来自汇总接口，
 * 由后端按分档规则算好——前端不自己数星星。条数为 0 的档照样显示、照样可点：
 * "差评 0"本身就是买家想知道的信息。</p>
 *
 * <p>用"查看更多"按钮而不是无限滚动：评价区下面还有商品详情，
 * 无限滚动会让人永远滚不到页面底部。</p>
 *
 * <p>状态由页面持有、以 prop 传入：购买面板上的"3.7 分 · 3 条评价"与这里用同一份汇总，
 * 各取一次就是两次请求、两个可能对不上的数字。</p>
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import EvaluationItem from './EvaluationItem.vue'
import EvaluationStars from './EvaluationStars.vue'
import type { ProductEvaluationsState } from '../../composables/commerce/useProductEvaluations'
import { positiveRate, type EvaluationFilter } from '../../features/commerce/model/evaluation'

const props = defineProps<{ evaluations: ProductEvaluationsState }>()

const { t } = useI18n()

const FILTERS: EvaluationFilter[] = ['all', 'with_images', 'positive', 'neutral', 'negative']

function countOf(filter: EvaluationFilter): number | null {
  const summary = props.evaluations.summary.value
  if (!summary) return null
  switch (filter) {
    case 'all': return summary.total
    case 'with_images': return summary.withImages
    case 'positive': return summary.positive
    case 'neutral': return summary.neutral
    case 'negative': return summary.negative
  }
}

function chipLabel(filter: EvaluationFilter): string {
  const count = countOf(filter)
  const label = t(`pages.market.evaluations.filters.${filter}`)
  return count === null ? label : `${label} ${count}`
}

const rate = computed(() => (props.evaluations.summary.value ? positiveRate(props.evaluations.summary.value) : null))
const roundedScore = computed(() => Math.round(props.evaluations.summary.value?.averageScore ?? 0))
/** 首屏未到、或换了筛选正在取（列表已清空）时都画骨架，不让列表区闪成一片空白。 */
const showSkeleton = computed(() =>
  !props.evaluations.loaded.value || (props.evaluations.loading.value && props.evaluations.items.value.length === 0))
</script>

<template>
  <section
    id="evaluations"
    data-testid="product-evaluations"
    class="scroll-mt-24 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] p-5"
  >
    <header class="flex flex-wrap items-end justify-between gap-4">
      <h2 class="text-lg font-bold text-[var(--md-sys-color-on-surface)]">
        {{ t('pages.market.evaluations.title') }}
        <span v-if="evaluations.summary.value" class="ml-1 text-sm font-normal text-[var(--md-sys-color-on-surface-variant)]">
          ({{ evaluations.summary.value.total }})
        </span>
        <!-- 默认好评计入总数与好评（主流平台同一口径），但要让买家知道其中多少不是买家亲口说的 -->
        <span
          v-if="evaluations.summary.value && evaluations.summary.value.systemDefaults > 0"
          data-testid="product-evaluations-defaults"
          class="ml-2 text-xs font-normal text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ t('pages.market.evaluations.systemDefaultsIncluded', { count: evaluations.summary.value.systemDefaults }) }}
        </span>
      </h2>
      <div
        v-if="evaluations.summary.value && evaluations.summary.value.averageScore !== null"
        data-testid="product-evaluations-score"
        class="flex items-center gap-3"
      >
        <span class="text-2xl font-bold tabular-nums text-[var(--md-sys-color-primary)]">
          {{ evaluations.summary.value.averageScore.toFixed(1) }}
        </span>
        <EvaluationStars :score="roundedScore" size="md" />
        <span v-if="rate !== null" data-testid="product-evaluations-rate" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('pages.market.evaluations.positiveRate', { rate }) }}
        </span>
      </div>
    </header>

    <div data-testid="product-evaluations-filters" class="mt-4 flex flex-wrap gap-2">
      <md-filter-chip
        v-for="filter in FILTERS"
        :key="filter"
        :data-testid="`product-evaluations-filter-${filter}`"
        :label="chipLabel(filter)"
        :selected="evaluations.filter.value === filter || undefined"
        @click="evaluations.switchFilter(filter)"
      />
    </div>

    <div v-if="evaluations.failed.value" role="alert" class="mt-4 space-y-3 text-sm">
      <p>{{ t('common.loadFailed') }}</p>
      <md-text-button data-testid="product-evaluations-retry" @click="evaluations.reload">{{ t('common.retry') }}</md-text-button>
    </div>
    <div v-else-if="showSkeleton" data-testid="product-evaluations-skeleton" class="mt-4 space-y-4" aria-hidden="true">
      <div v-for="index in 2" :key="index" class="flex gap-3">
        <div class="ef-shimmer size-9 rounded-full" />
        <div class="flex-1 space-y-2">
          <div class="ef-shimmer h-3 w-40 rounded-full" />
          <div class="ef-shimmer h-3 w-full rounded-full" />
        </div>
      </div>
    </div>

    <p
      v-else-if="evaluations.items.value.length === 0"
      data-testid="product-evaluations-empty"
      class="mt-6 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]"
    >
      {{ evaluations.filter.value === 'all' ? t('pages.market.evaluations.empty') : t('pages.market.evaluations.emptyFiltered') }}
    </p>

    <div v-else class="mt-2 divide-y divide-[var(--md-sys-color-outline-variant)]">
      <EvaluationItem v-for="evaluation in evaluations.items.value" :key="evaluation.id" :evaluation="evaluation" />
    </div>

    <div v-if="evaluations.hasMore.value" class="mt-2 text-center">
      <md-text-button
        data-testid="product-evaluations-more"
        :disabled="evaluations.loadingMore.value || undefined"
        @click="evaluations.loadMore"
      >
        {{ t('pages.market.evaluations.loadMore') }}
      </md-text-button>
    </div>
  </section>
</template>
