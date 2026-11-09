<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { CreatorMetricTotals } from '../../features/content/api/content-creator-dashboard'
import MaterialChart from '../charts/MaterialChart.vue'
import type { ChartDatum } from '../../features/analytics/model/chart'

const props = defineProps<{ totals: CreatorMetricTotals }>()
const { t, locale } = useI18n()
const rows = computed<ChartDatum[]>(() => [
  { key: 'likes', label: t('creator.metrics.likes'), value: props.totals.totalLikes, color: 'tertiary' },
  { key: 'comments', label: t('creator.metrics.comments'), value: props.totals.totalComments, color: 'success' },
  { key: 'favorites', label: t('creator.metrics.favorites'), value: props.totals.totalFavorites, color: 'primary' }
])
const number = computed(() => new Intl.NumberFormat(locale.value))
</script>

<template>
  <section data-testid="creator-interaction-chart" class="rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-4">
    <h2 class="text-sm font-semibold">{{ t('creator.data.charts.interactions') }}</h2>
    <p class="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('creator.data.charts.cumulative') }}</p>
    <div class="mt-2 h-56"><MaterialChart kind="comparison" :items="rows" :label="t('creator.data.charts.interactions')" /></div>
    <dl class="sr-only">
      <div v-for="row in rows" :key="row.key">
        <dt>{{ row.label }}</dt>
        <dd>{{ number.format(row.value) }}</dd>
      </div>
    </dl>
  </section>
</template>
