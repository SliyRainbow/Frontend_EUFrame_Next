<script setup lang="ts">
/**
 * 商户工作台数据概览图表：订单状态分布环形图 + 店铺结算资金构成对比图。
 *
 * 数据直接取自商户订单汇总（/api/v1/commerce/merchant/orders/summary）与结算概况
 * （/api/v1/commerce/merchant/settlements/summary），不拼接无出处的估算值。
 */
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import MaterialChart from '../charts/MaterialChart.vue'
import EmptyState from '../ui/EmptyState.vue'
import { chartColorToken, type ChartColorRole, type ChartDatum } from '../../features/analytics/model/chart'
import type { MerchantOrderSummary } from '../../features/commerce/api/merchant-order'
import type { OrderStatus } from '../../features/commerce/model/order'
import type { MerchantFunds } from '../../features/commerce/model/settlement'
import { moneyLabel } from '../../features/commerce/presentation/merchant-finance'
import { normalizeAmount } from '../../utils/amount'

const props = defineProps<{
  orderSummary: MerchantOrderSummary
  funds: MerchantFunds | null
}>()

const { t, locale } = useI18n()

const ORDER_STATUS_SERIES: ReadonlyArray<{ status: OrderStatus; color: ChartColorRole }> = [
  { status: 'PAID', color: 'warning' },
  { status: 'SHIPPED', color: 'secondary' },
  { status: 'PENDING_PAYMENT', color: 'outline' },
  { status: 'FULFILLED', color: 'success' },
  { status: 'CANCELLED', color: 'tertiary' },
  { status: 'REFUNDED', color: 'error' }
]

const activeStatusKey = ref<string | null>(null)

const orderItems = computed<ChartDatum[]>(() =>
  ORDER_STATUS_SERIES.map(({ status, color }) => ({
    key: status,
    label: t(`merchant.orders.status.${status.toLowerCase()}`),
    value: Math.max(0, props.orderSummary[status] ?? 0),
    color
  }))
)

const totalOrders = computed(() => orderItems.value.reduce((sum, item) => sum + item.value, 0))
const selectedOrderItem = computed(() => orderItems.value.find(item => item.key === activeStatusKey.value))
const numberFmt = computed(() => new Intl.NumberFormat(locale.value))
const percentFmt = computed(() => new Intl.NumberFormat(locale.value, { style: 'percent', maximumFractionDigits: 1 }))
const percentage = (value: number) => percentFmt.value.format(totalOrders.value ? value / totalOrders.value : 0)

function toChartAmount(amount: string | null | undefined): number {
  const normalized = normalizeAmount(amount)
  if (!normalized) return 0
  const parsed = Number(normalized)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

const fundRows = computed(() => {
  const current = props.funds
  if (!current) return []
  return [
    {
      key: 'available',
      label: t('merchant.dashboard.charts.fundsItems.available'),
      value: toChartAmount(current.availableAmount),
      formatted: moneyLabel(current.availableAmount, t),
      color: 'success' as ChartColorRole
    },
    {
      key: 'pending',
      label: t('merchant.dashboard.charts.fundsItems.pending'),
      value: toChartAmount(current.pendingAmount),
      formatted: moneyLabel(current.pendingAmount, t),
      color: 'warning' as ChartColorRole
    },
    {
      key: 'withdrawing',
      label: t('merchant.dashboard.charts.fundsItems.withdrawing'),
      value: toChartAmount(current.withdrawingAmount),
      formatted: moneyLabel(current.withdrawingAmount, t),
      color: 'secondary' as ChartColorRole
    },
    {
      key: 'withdrawn',
      label: t('merchant.dashboard.charts.fundsItems.withdrawn'),
      value: toChartAmount(current.withdrawnAmount),
      formatted: moneyLabel(current.withdrawnAmount, t),
      color: 'primary' as ChartColorRole
    },
    {
      key: 'commission',
      label: t('merchant.dashboard.charts.fundsItems.commission'),
      value: toChartAmount(current.settledCommissionAmount),
      formatted: moneyLabel(current.settledCommissionAmount, t),
      color: 'tertiary' as ChartColorRole
    }
  ]
})

const fundChartItems = computed<ChartDatum[]>(() =>
  fundRows.value.map(({ key, label, value, color }) => ({ key, label, value, color }))
)
</script>

<template>
  <div data-testid="merchant-overview-charts" class="grid gap-4 xl:grid-cols-2">
    <section
      data-testid="merchant-order-status-chart"
      class="min-w-0 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-lowest)] p-5"
    >
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          {{ t('merchant.dashboard.charts.orderStatusTitle') }}
        </h2>
        <span class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('merchant.common.totalCount', { count: numberFmt.format(totalOrders) }) }}
        </span>
      </div>

      <div class="mt-4 flex flex-wrap items-center justify-center gap-5">
        <div class="relative size-44 shrink-0">
          <MaterialChart
            kind="distribution"
            :items="orderItems"
            :label="t('merchant.dashboard.charts.orderStatusTitle')"
            :active-key="activeStatusKey"
            @activate="activeStatusKey = $event"
          />
          <div class="pointer-events-none absolute inset-0 grid content-center justify-items-center gap-0.5 px-4 text-center">
            <span class="text-2xl font-bold tabular-nums text-[var(--md-sys-color-on-surface)]">
              {{ numberFmt.format(selectedOrderItem?.value ?? totalOrders) }}
            </span>
            <span class="line-clamp-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ selectedOrderItem?.label ?? t('merchant.dashboard.charts.orderStatusTotal') }}
            </span>
          </div>
        </div>

        <ul class="min-w-44 flex-1 space-y-1">
          <li v-for="item in orderItems" :key="item.key">
            <button
              type="button"
              class="flex min-h-9 w-full items-center gap-2.5 rounded-full px-3 text-left text-sm transition-colors hover:bg-[var(--md-sys-color-surface-container)] focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]"
              :class="{ 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]': activeStatusKey === item.key }"
              :aria-pressed="activeStatusKey === item.key"
              @click="activeStatusKey = activeStatusKey === item.key ? null : item.key"
              @focus="activeStatusKey = item.key"
              @blur="activeStatusKey = null"
              @mouseenter="activeStatusKey = item.key"
              @mouseleave="activeStatusKey = null"
            >
              <span class="size-2.5 shrink-0 rounded-full" :style="{ backgroundColor: chartColorToken(item.color) }" />
              <span class="min-w-0 flex-1 truncate">{{ item.label }}</span>
              <span class="font-semibold tabular-nums">{{ numberFmt.format(item.value) }}</span>
              <span class="w-12 text-right text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                {{ percentage(item.value) }}
              </span>
            </button>
          </li>
        </ul>
      </div>
    </section>

    <section
      data-testid="merchant-funds-chart"
      class="min-w-0 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-lowest)] p-5"
    >
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div class="min-w-0">
          <h2 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
            {{ t('merchant.dashboard.charts.fundsTitle') }}
          </h2>
          <p class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('merchant.dashboard.charts.fundsSubtitle') }}
          </p>
        </div>
        <span
          v-if="funds"
          class="rounded-full bg-[var(--md-sys-color-surface-container)] px-2.5 py-1 text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ t('merchant.dashboard.charts.settledSummary', { orders: funds.settledOrders, points: numberFmt.format(funds.settledPoints) }) }}
        </span>
      </div>

      <template v-if="funds">
        <div class="mt-3 h-52">
          <MaterialChart
            kind="comparison"
            :items="fundChartItems"
            :label="t('merchant.dashboard.charts.fundsTitle')"
          />
        </div>
        <dl class="sr-only">
          <div v-for="row in fundRows" :key="row.key">
            <dt>{{ row.label }}</dt>
            <dd>{{ row.formatted }}</dd>
          </div>
        </dl>
      </template>
      <div v-else class="mt-4">
        <EmptyState compact icon="i-lucide-wallet" :message="t('merchant.dashboard.charts.fundsUnavailable')" />
      </div>
    </section>
  </div>
</template>
