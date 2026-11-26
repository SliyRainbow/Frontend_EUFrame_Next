<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
/**
 * 商户平台 · 工作台。
 *
 * 首屏聚合店铺经营状态、待办履约指标（待发货、在途、待付款、售后）、可提现余额，
 * 以及基于真实订单汇总与结算账本渲染的订单状态分布图与资金构成图。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRuntimeConfig } from '#imports'
import AdminStatusBadge, { type AdminStatusTone } from '../../components/admin/AdminStatusBadge.vue'
import MerchantAvatar from '../../components/commerce/MerchantAvatar.vue'
import MerchantOverviewCharts from '../../components/merchant/MerchantOverviewCharts.vue'
import MerchantSuspendedNotice from '../../components/merchant/MerchantSuspendedNotice.vue'
import { useMerchantWorkspace } from '../../composables/commerce/useMerchantWorkspace'
import { useMerchantOrderSummary } from '../../composables/commerce/useMerchantOrderSummary'
import { useMerchantAfterSaleSummary } from '../../composables/commerce/useMerchantAfterSaleSummary'
import { useSeo } from '../../composables/ui/useSeo'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { ApiError } from '../../services/http'
import { fetchSettlementSummary } from '../../features/commerce/api/merchant-finance'
import type { OrderStatus } from '../../features/commerce/model/order'
import type { MerchantFunds } from '../../features/commerce/model/settlement'
import { moneyLabel } from '../../features/commerce/presentation/merchant-finance'

definePageMeta({ layout: 'merchant', middleware: ['merchant'] })

const { t } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const merchant = useMerchantWorkspace()
const summary = useMerchantOrderSummary()
const afterSales = useMerchantAfterSaleSummary()
const { sessionKey } = useAuthSession()
const reads = useRequestScope(sessionKey)

/** 结算概况；没取到时为 null，卡片写「—」而不是「¥0.00」（不把「查不到」说成「没有钱」）。 */
const funds = ref<MerchantFunds | null>(null)
watch(sessionKey, () => {
  funds.value = null
}, { flush: 'sync' })

const availableAmount = computed(() => funds.value?.availableAmount ?? null)

async function loadFunds() {
  const request = reads.begin(true)
  try {
    const result = await fetchSettlementSummary({ apiBase, signal: request.signal })
    if (request.current()) funds.value = result
  } catch (error) {
    // 路由离开或重拉主动取消的请求不弹全局错误；真实故障由全局钩子提示，卡片照常可点进资金页
    if (!request.current() && error instanceof ApiError) error.silent = true
  } finally {
    request.finish()
  }
}

const shopStatusTone = computed<AdminStatusTone>(() => {
  const status = merchant.workspace.value?.status
  if (status === 'ACTIVE') return 'success'
  if (status === 'SUSPENDED') return 'warning'
  return 'neutral'
})

/** 待办卡片：顺序即处理优先级——先发货，再看在途，最后是待买家付款。 */
const TODO_CARDS: ReadonlyArray<{
  status: OrderStatus
  icon: string
  toneClass: string
}> = [
  {
    status: 'PAID',
    icon: 'i-lucide-package-check',
    toneClass: 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]'
  },
  {
    status: 'SHIPPED',
    icon: 'i-lucide-truck',
    toneClass: 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
  },
  {
    status: 'PENDING_PAYMENT',
    icon: 'i-lucide-clock',
    toneClass: 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
  }
]

const todos = computed(() => TODO_CARDS.map(card => ({
  ...card,
  count: summary.countOf(card.status),
  labelKey: `merchant.dashboard.todo.${card.status.toLowerCase()}`,
  to: `/merchant/orders?status=${card.status}`
})))

const quickLinks = computed(() => [
  { testId: 'merchant-dashboard-products-link', to: '/merchant/products', icon: 'i-lucide-package', labelKey: 'merchant.nav.items.products' },
  { testId: 'merchant-dashboard-orders-link', to: '/merchant/orders', icon: 'i-lucide-receipt', labelKey: 'merchant.nav.items.orders' },
  { testId: 'merchant-dashboard-promotions-link', to: '/merchant/promotions', icon: 'i-lucide-badge-percent', labelKey: 'merchant.nav.items.promotions' },
  { testId: 'merchant-dashboard-evaluations-link', to: '/merchant/evaluations', icon: 'i-lucide-message-square-text', labelKey: 'merchant.nav.items.evaluations' },
  { testId: 'merchant-dashboard-settings-link', to: '/merchant/settings', icon: 'i-lucide-store', labelKey: 'merchant.nav.items.settings' }
])

onMounted(() => {
  void merchant.ensureLoaded()
  void summary.refresh()
  void loadFunds()
})

useSeo({
  title: () => t('merchant.dashboard.title'),
  robots: 'noindex,nofollow'
})
</script>

<template>
  <section data-testid="merchant-dashboard-page" class="space-y-5">
    <header class="flex flex-wrap items-center justify-between gap-4 rounded-[var(--md-sys-shape-extra-large)] border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-low)] p-5">
      <div class="flex min-w-0 items-center gap-4">
        <MerchantAvatar
          v-if="merchant.workspace.value"
          :src="merchant.workspace.value.avatarUrl"
          :name="merchant.workspace.value.displayName"
          size="md"
        />
        <div class="min-w-0 space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <h1 class="truncate text-lg font-bold text-[var(--md-sys-color-on-surface)] sm:text-xl">
              {{ merchant.workspace.value?.displayName ?? t('merchant.dashboard.title') }}
            </h1>
            <AdminStatusBadge
              v-if="merchant.workspace.value"
              :tone="shopStatusTone"
              :label="t(`merchant.settings.statusValue.${merchant.workspace.value.status.toLowerCase()}`)"
            />
            <span
              v-if="merchant.workspace.value?.tierCode"
              class="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2.5 py-0.5 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]"
            >
              {{ merchant.workspace.value.tierCode }}
            </span>
          </div>
          <p class="line-clamp-2 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)] sm:text-sm">
            {{ merchant.workspace.value?.summary || t('merchant.dashboard.description') }}
          </p>
        </div>
      </div>

      <div v-if="merchant.workspace.value?.active" class="flex shrink-0 items-center gap-2">
        <NuxtLink
          :to="`/market/shops/${merchant.workspace.value.merchantId}`"
          data-testid="merchant-dashboard-visit-shop"
          class="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 text-xs font-medium text-[var(--md-sys-color-on-surface)] transition-colors hover:border-[var(--md-sys-color-primary)] hover:text-[var(--md-sys-color-primary)]"
        >
          <UIcon name="i-lucide-external-link" class="size-3.5" />
          {{ t('merchant.dashboard.visitShop') }}
        </NuxtLink>
      </div>
    </header>

    <!-- 停用提示常驻在最上方：店主必须先知道店铺不能经营，再去看待办 -->
    <MerchantSuspendedNotice />

    <div v-if="summary.pending.value && !summary.loaded.value" data-testid="merchant-dashboard-skeleton" class="space-y-4" aria-hidden="true">
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div v-for="placeholder in 5" :key="placeholder" class="ef-shimmer h-24 rounded-[var(--md-sys-shape-extra-large)]" />
      </div>
      <div class="grid gap-4 xl:grid-cols-2">
        <div class="ef-shimmer h-64 rounded-[var(--md-sys-shape-large)]" />
        <div class="ef-shimmer h-64 rounded-[var(--md-sys-shape-large)]" />
      </div>
    </div>

    <LoadErrorState v-else-if="!summary.loaded.value" :message="t('common.loadFailed')" retry-test-id="merchant-dashboard-retry" @retry="summary.refresh" />

    <template v-else>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <NuxtLink
          v-for="todo in todos"
          :key="todo.status"
          :data-testid="`merchant-todo-${todo.status.toLowerCase()}`"
          :to="todo.to"
          class="group flex items-center gap-3.5 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-4 transition-colors hover:bg-[var(--md-sys-color-surface-container)]"
        >
          <span :class="['grid size-11 shrink-0 place-items-center rounded-xl', todo.toneClass]">
            <UIcon :name="todo.icon" class="size-5" />
          </span>
          <div class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <span class="truncate">{{ t(todo.labelKey) }}</span>
              <UIcon name="i-lucide-arrow-up-right" class="size-3.5 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--md-sys-color-primary)] group-hover:opacity-100" />
            </div>
            <div class="mt-1 text-2xl font-extrabold tabular-nums text-[var(--md-sys-color-on-surface)]">{{ todo.count }}</div>
          </div>
        </NuxtLink>

        <NuxtLink
          data-testid="merchant-todo-after_sales"
          to="/merchant/after-sales"
          class="group flex items-center gap-3.5 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-4 transition-colors hover:bg-[var(--md-sys-color-surface-container)]"
        >
          <span class="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]">
            <UIcon name="i-lucide-heart-handshake" class="size-5" />
          </span>
          <div class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <span class="truncate">{{ t('merchant.dashboard.todo.after_sales') }}</span>
              <UIcon name="i-lucide-arrow-up-right" class="size-3.5 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--md-sys-color-primary)] group-hover:opacity-100" />
            </div>
            <div class="mt-1 text-2xl font-extrabold tabular-nums text-[var(--md-sys-color-on-surface)]">{{ afterSales.total.value }}</div>
          </div>
        </NuxtLink>

        <!-- 待办之后是钱：结算到手、能提出来的那部分 -->
        <NuxtLink
          data-testid="merchant-dashboard-available"
          to="/merchant/finance"
          class="group flex items-center gap-3.5 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-4 transition-colors hover:bg-[var(--md-sys-color-surface-container)] sm:col-span-2 lg:col-span-1"
        >
          <span class="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--md-custom-color-success-container)] text-[var(--md-custom-color-on-success-container)]">
            <UIcon name="i-lucide-wallet" class="size-5" />
          </span>
          <div class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <span class="truncate">{{ t('merchant.dashboard.available') }}</span>
              <UIcon name="i-lucide-arrow-up-right" class="size-3.5 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--md-sys-color-primary)] group-hover:opacity-100" />
            </div>
            <div class="mt-1 break-all text-2xl font-extrabold tabular-nums text-[var(--md-sys-color-primary)]">
              {{ moneyLabel(availableAmount, t) }}
            </div>
          </div>
        </NuxtLink>
      </div>

      <MerchantOverviewCharts :order-summary="summary.summary.value" :funds="funds" />
    </template>

    <section class="space-y-2.5">
      <h2 class="px-1 text-xs font-semibold tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('merchant.dashboard.quickActionsTitle') }}
      </h2>
      <nav class="flex flex-wrap gap-2.5">
        <NuxtLink
          v-for="link in quickLinks"
          :key="link.to"
          :data-testid="link.testId"
          :to="link.to"
          class="inline-flex h-9 items-center gap-2 rounded-full border border-[var(--md-sys-color-outline-variant)]/70 bg-[var(--md-sys-color-surface-container-lowest)] px-4 text-sm font-medium text-[var(--md-sys-color-on-surface)] transition-colors hover:border-[var(--md-sys-color-primary)] hover:text-[var(--md-sys-color-primary)]"
        >
          <UIcon :name="link.icon" class="size-4 text-[var(--md-sys-color-primary)]" />
          {{ t(link.labelKey) }}
        </NuxtLink>
      </nav>
    </section>
  </section>
</template>
