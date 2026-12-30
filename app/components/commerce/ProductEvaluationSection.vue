<script setup lang="ts">
import LoadErrorState from '../ui/LoadErrorState.vue'
/**
 * 商品评价汇总、筛选与分页列表。
 *
 * 汇总由父级共享，分档计数以服务端结果为准；显式加载更多，保持下方商品详情可访问。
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
    class="scroll-mt-20 p-5"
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
        class="flex items-center gap-2.5"
      >
        <span class="text-2xl leading-none font-bold tabular-nums text-[var(--md-sys-color-primary)]">
          {{ evaluations.summary.value.averageScore.toFixed(1) }}
        </span>
        <EvaluationStars :score="roundedScore" size="md" />
        <span v-if="rate !== null" data-testid="product-evaluations-rate" class="text-sm leading-none tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('pages.market.evaluations.positiveRate', { rate }) }}
        </span>
      </div>
    </header>

    <div v-if="evaluations.summary.value && evaluations.summary.value.total > 0" data-testid="product-evaluations-filters" class="mt-4 flex flex-wrap gap-2">
      <md-filter-chip
        v-for="filter in FILTERS"
        :key="filter"
        :data-testid="`product-evaluations-filter-${filter}`"
        :label="chipLabel(filter)"
        :selected="evaluations.filter.value === filter || undefined"
        @click="evaluations.switchFilter(filter)"
      />
    </div>

    <LoadErrorState v-if="evaluations.failed.value" compact :pending="evaluations.loading.value" :message="t('common.loadFailed')" retry-test-id="product-evaluations-retry" @retry="evaluations.reload" />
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
      class="my-6 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]"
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
