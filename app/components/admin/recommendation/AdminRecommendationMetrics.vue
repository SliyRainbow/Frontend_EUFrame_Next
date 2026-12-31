<script setup lang="ts">
/**
 * 管理端推荐效果：汇总首页和分区个性化推荐各召回渠道的曝光、点击与点击率。
 *
 * 离线评估只能拿历史互动回放，这里是真实流量：哪一路点得多、哪一路曝光多却没人点，是调排序权重的线上依据。
 * 曝光、点击都按人去重（服务端做），这里只负责按时段取数、算合计与点击率。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import PageHeader from '../../ui/PageHeader.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../AdminListToolbar.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
import StatCard from '../StatCard.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import { fetchRecommendationMetrics } from '../../../features/recommendation/api/metricsAdmin'
import {
  RECOMMENDATION_REASON_CHANNELS,
  type DailyReasonMetrics,
  type HomeFeedMetrics,
  type ReasonMetrics,
  type RecommendationReasonChannel
} from '../../../features/recommendation/model/recommendation'

withDefaults(defineProps<{
  showHeader?: boolean
}>(), {
  showHeader: true
})

const RANGES = [7, 14, 30, 90] as const
const REASON_ORDER = new Map(RECOMMENDATION_REASON_CHANNELS.map((reason, index) => [reason, index]))

const { t, locale } = useI18n()
const feedback = useFeedback()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined

const days = ref<number>(14)
const scope = ref('ALL')
const scopeOptions = computed(() => ['ALL', 'HOME', 'VIDEO', 'MUSIC', 'GALLERY', 'LITERATURE', 'GAME', 'LEGACY']
  .map(value => ({ value, label: t(`admin.recommendationMetrics.scopes.${value}`) })))
const metrics = ref<HomeFeedMetrics | null>(null)
const pending = ref(false)
const { sessionKey } = useAuthSession()
const reads = useRequestScope(() => JSON.stringify([sessionKey.value, days.value, scope.value]))
watch(sessionKey, () => { metrics.value = null; pending.value = false }, { flush: 'sync' })

const tabs = computed<AdminToolbarTab[]>(() => RANGES.map(range => ({
  key: String(range),
  label: t('admin.recommendationMetrics.range', { days: range })
})))

const period = computed(() => metrics.value?.from
  ? t('admin.recommendationMetrics.period', { from: metrics.value.from, to: metrics.value.to })
  : '')

const overall = computed(() => {
  const totals = metrics.value?.totals ?? []
  const impressions = totals.reduce((sum, row) => sum + row.impressions, 0)
  const clicks = totals.reduce((sum, row) => sum + row.clicks, 0)
  return { impressions, clicks, clickRate: impressions > 0 ? clicks / impressions : null }
})

const reasonColumns = computed<AdminTableColumn[]>(() => [
  { key: 'reason', label: t('admin.recommendationMetrics.columns.reason') },
  { key: 'impressions', label: t('admin.recommendationMetrics.columns.impressions'), width: '8rem', align: 'right' },
  { key: 'clicks', label: t('admin.recommendationMetrics.columns.clicks'), width: '8rem', align: 'right' },
  { key: 'clickRate', label: t('admin.recommendationMetrics.columns.clickRate'), width: '8rem', align: 'right' }
])
const dailyColumns = computed<AdminTableColumn[]>(() => [
  { key: 'date', label: t('admin.recommendationMetrics.columns.date'), width: '9rem' },
  ...reasonColumns.value
])

// 最近的一天在最上面，同一天里理由的顺序与合计表一致
const dailyRows = computed(() => [...(metrics.value?.days ?? [])].sort((left, right) =>
  right.date.localeCompare(left.date) || (REASON_ORDER.get(left.reason) ?? 0) - (REASON_ORDER.get(right.reason) ?? 0)))

function reasonLabel(reason: RecommendationReasonChannel): string {
  return t(`admin.recommendationMetrics.reasons.${reason}`)
}

function count(value: number): string {
  return value.toLocaleString(locale.value)
}

function rate(value: number | null): string {
  return value === null ? '—' : `${(value * 100).toFixed(1)}%`
}

async function load() {
  const request = reads.begin(true)
  pending.value = true
  try {
    const result = await fetchRecommendationMetrics(days.value, { apiBase, signal: request.signal, scope: scope.value })
    if (request.current()) metrics.value = result
  } catch (error) {
    if (!request.current()) return
    // 页面已用 toast 展示，置 silent 阻止全局 http-errors 插件再弹一次
    if (error instanceof ApiError) error.silent = true
    feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

function pickRange(key: string) {
  days.value = Number(key)
  void load()
}

function pickScope(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  if (scopeOptions.value.some(option => option.value === value)) scope.value = value
}

onMounted(load)
watch(scope, () => { metrics.value = null; void load() })
</script>

<template>
  <div data-testid="admin-recommendation-metrics-page" class="space-y-4">
    <PageHeader
      v-if="showHeader"
      icon="i-lucide-chart-column"
      :title="t('admin.recommendationMetrics.title')"
      :description="t('admin.recommendationMetrics.description')"
    />

    <AdminListToolbar
      :tabs="tabs"
      :active-key="String(days)"
      :tabs-label="t('admin.recommendationMetrics.rangeLabel')"
      :pending="pending"
      :searchable="false"
      test-id="admin-recommendation-metrics-toolbar"
      @update:active-key="pickRange"
    >
      <template #extra>
        <span
          v-if="period"
          data-testid="admin-recommendation-period"
          class="text-xs font-medium tabular-nums text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ period }}
        </span>
        <md-outlined-select
          data-testid="admin-recommendation-scope"
          class="scope-select"
          menu-positioning="fixed"
          :value="scope"
          :label="t('admin.recommendationMetrics.scopeLabel')"
          @change="pickScope"
        >
          <md-select-option v-for="option in scopeOptions" :key="option.value" :value="option.value">
            <div slot="headline">
              {{ option.label }}
            </div>
          </md-select-option>
        </md-outlined-select>
      </template>
    </AdminListToolbar>
    <div class="grid gap-3 sm:grid-cols-3">
      <StatCard
        data-testid="admin-recommendation-metrics-impressions"
        icon="i-lucide-eye"
        :label="t('admin.recommendationMetrics.impressions')"
        :value="count(overall.impressions)"
      />
      <StatCard
        data-testid="admin-recommendation-metrics-clicks"
        icon="i-lucide-mouse-pointer-click"
        tone="amber"
        :label="t('admin.recommendationMetrics.clicks')"
        :value="count(overall.clicks)"
      />
      <StatCard
        data-testid="admin-recommendation-metrics-click-rate"
        icon="i-lucide-percent"
        tone="emerald"
        :label="t('admin.recommendationMetrics.clickRate')"
        :value="rate(overall.clickRate)"
      />
    </div>
    <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
      {{ t('admin.recommendationMetrics.note') }}
    </p>

    <section class="space-y-2" data-testid="admin-recommendation-metrics-by-reason">
      <h2 class="text-base font-semibold text-[var(--md-sys-color-on-surface)]">
        {{ t('admin.recommendationMetrics.byReason') }}
      </h2>
      <DataTable
        :columns="reasonColumns"
        :rows="metrics?.totals ?? []"
        :row-key="row => (row as ReasonMetrics).reason"
        :loading="pending && !metrics"
        :refreshing="pending && Boolean(metrics)"
        :empty-text="t('admin.recommendationMetrics.empty')"
      >
        <template #cell-reason="{ row }">
          {{ reasonLabel((row as ReasonMetrics).reason) }}
        </template>
        <template #cell-impressions="{ row }">
          <span class="tabular-nums">{{ count((row as ReasonMetrics).impressions) }}</span>
        </template>
        <template #cell-clicks="{ row }">
          <span class="tabular-nums">{{ count((row as ReasonMetrics).clicks) }}</span>
        </template>
        <template #cell-clickRate="{ row }">
          <span class="tabular-nums">{{ rate((row as ReasonMetrics).clickRate) }}</span>
        </template>
      </DataTable>
    </section>

    <section class="space-y-2" data-testid="admin-recommendation-metrics-daily">
      <h2 class="text-base font-semibold text-[var(--md-sys-color-on-surface)]">
        {{ t('admin.recommendationMetrics.daily') }}
      </h2>
      <DataTable
        :columns="dailyColumns"
        :rows="dailyRows"
        :row-key="row => `${(row as DailyReasonMetrics).date}:${(row as DailyReasonMetrics).reason}`"
        :loading="pending && !metrics"
        :refreshing="pending && Boolean(metrics)"
        :empty-text="t('admin.recommendationMetrics.empty')"
      >
        <template #cell-date="{ row }">
          <span class="tabular-nums">{{ (row as DailyReasonMetrics).date }}</span>
        </template>
        <template #cell-reason="{ row }">
          {{ reasonLabel((row as DailyReasonMetrics).reason) }}
        </template>
        <template #cell-impressions="{ row }">
          <span class="tabular-nums">{{ count((row as DailyReasonMetrics).impressions) }}</span>
        </template>
        <template #cell-clicks="{ row }">
          <span class="tabular-nums">{{ count((row as DailyReasonMetrics).clicks) }}</span>
        </template>
        <template #cell-clickRate="{ row }">
          <span class="tabular-nums">{{ rate((row as DailyReasonMetrics).clickRate) }}</span>
        </template>
      </DataTable>
    </section>
  </div>
</template>

<style scoped>
.scope-select {
  width: 11rem;
  align-self: center;
  --md-outlined-field-top-space: 8px;
  --md-outlined-field-bottom-space: 8px;
  --md-outlined-select-text-field-container-shape: 10px;
}
</style>
