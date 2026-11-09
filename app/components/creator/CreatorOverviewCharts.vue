<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import CreatorDistributionChart from './CreatorDistributionChart.vue'
import { CREATOR_CONTENT_TYPES, CREATOR_WORK_STATUSES, type CreatorDashboard } from '../../features/content/api/content-creator-dashboard'
import type { ChartColorRole } from '../../features/analytics/model/chart'

const props = defineProps<{ dashboard: CreatorDashboard }>()
const { t } = useI18n()
const typeColors: ChartColorRole[] = ['primary', 'tertiary', 'success', 'warning', 'secondary']
const statusColors: ChartColorRole[] = ['outline', 'warning', 'error', 'success', 'secondary']
const types = computed(() => CREATOR_CONTENT_TYPES.map((key, index) => ({ key, label: t(`creator.types.${key}.label`), value: props.dashboard.publishedByType[key] ?? 0, color: typeColors[index]! })))
const statuses = computed(() => CREATOR_WORK_STATUSES.map((key, index) => ({ key, label: t(`creator.status.${key}`), value: props.dashboard.statusCounts[key] ?? 0, color: statusColors[index]! })))
</script>

<template>
  <div data-testid="creator-overview-charts" class="grid gap-5 xl:grid-cols-2">
    <CreatorDistributionChart data-testid="creator-type-chart" :title="t('creator.data.types.title')" :total-label="t('creator.status.PUBLISHED')" :items="types" />
    <CreatorDistributionChart data-testid="creator-status-chart" :title="t('creator.data.charts.statusTitle')" :total-label="t('creator.data.charts.allWorks')" :items="statuses" />
  </div>
</template>
