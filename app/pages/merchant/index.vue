<script setup lang="ts">
/**
 * 商户平台 · 工作台。
 *
 * 只回答一个问题：「我现在要处理什么」。所以首屏是待办数字与直达链接，
 * 不摆经营大盘——销量、营收要等订单统计口径定下来再做，先放一个看着热闹
 * 却没有出处的图表，比不放更糟。
 *
 * 待办卡片之后跟一张「可提现」：结算到手、能提出来的钱，点进去就是资金页。
 * 它与资金页读同一个接口（结算概况），不在这里另算。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRuntimeConfig } from '#imports'
import MerchantAvatar from '../../components/commerce/MerchantAvatar.vue'
import MerchantSuspendedNotice from '../../components/merchant/MerchantSuspendedNotice.vue'
import { useMerchantWorkspace } from '../../composables/commerce/useMerchantWorkspace'
import { useMerchantOrderSummary } from '../../composables/commerce/useMerchantOrderSummary'
import { useSeo } from '../../composables/ui/useSeo'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { fetchSettlementSummary } from '../../features/commerce/api/merchant-finance'
import type { OrderStatus } from '../../features/commerce/model/order'
import { moneyLabel } from '../../features/commerce/presentation/merchant-finance'

definePageMeta({ layout: 'merchant', middleware: ['merchant'] })

const { t } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const merchant = useMerchantWorkspace()
const summary = useMerchantOrderSummary()
const { sessionKey } = useAuthSession()
const reads = useRequestScope(sessionKey)

/** 可提现金额；没取到时为 null，卡片写「—」而不是「¥0.00」（不把「查不到」说成「没有钱」）。 */
const availableAmount = ref<string | null>(null)
watch(sessionKey, () => { availableAmount.value = null }, { flush: 'sync' })

async function loadAvailable() {
  const request = reads.begin(true)
  try {
    const result = await fetchSettlementSummary({ apiBase, signal: request.signal })
    if (request.current()) availableAmount.value = result.availableAmount
  } catch {
    // 全局错误钩子已提示；卡片照常可点，进资金页再看
  } finally { request.finish() }
}

/** 待办卡片：顺序即处理优先级——先发货，再看在途，最后才是流水式的已完成。 */
const TODO_STATUSES: OrderStatus[] = ['PAID', 'SHIPPED', 'PENDING_PAYMENT']

const todos = computed(() => TODO_STATUSES.map(status => ({
  status,
  count: summary.countOf(status),
  labelKey: `merchant.dashboard.todo.${status.toLowerCase()}`,
  to: `/merchant/orders?status=${status}`
})))

onMounted(() => {
  void merchant.ensureLoaded()
  void summary.refresh()
  void loadAvailable()
})

useSeo({
  title: () => t('merchant.dashboard.title'),
  robots: 'noindex,nofollow'
})
</script>

<template>
  <section data-testid="merchant-dashboard-page" class="space-y-6">
    <header class="flex items-center gap-4">
      <MerchantAvatar
        v-if="merchant.workspace.value"
        :src="merchant.workspace.value.avatarUrl"
        :name="merchant.workspace.value.displayName"
        size="md"
      />
      <div class="min-w-0 space-y-1.5">
        <h1 class="text-xl font-bold text-[var(--md-sys-color-on-surface)]">
          {{ merchant.workspace.value?.displayName ?? t('merchant.dashboard.title') }}
        </h1>
        <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('merchant.dashboard.description') }}
        </p>
      </div>
    </header>

    <!-- 停用提示常驻在最上方：店主必须先知道店铺不能经营，再去看待办 -->
    <MerchantSuspendedNotice />

    <div v-if="summary.pending.value && !summary.loaded.value" data-testid="merchant-dashboard-skeleton" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-hidden="true">
      <div v-for="placeholder in 4" :key="placeholder" class="ef-shimmer h-28 rounded-[var(--md-sys-shape-large)]" />
    </div>

    <div v-else-if="!summary.loaded.value" role="alert" class="space-y-3 text-sm">
      <p>{{ t('common.loadFailed') }}</p>
      <md-text-button data-testid="merchant-dashboard-retry" @click="summary.refresh">{{ t('common.retry') }}</md-text-button>
    </div>

    <div v-else class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <NuxtLink
        v-for="todo in todos"
        :key="todo.status"
        :data-testid="`merchant-todo-${todo.status.toLowerCase()}`"
        :to="todo.to"
        class="flex flex-col gap-2 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] p-5 transition-colors hover:border-[var(--md-sys-color-primary)]"
      >
        <span class="text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t(todo.labelKey) }}</span>
        <span class="text-3xl font-bold text-[var(--md-sys-color-primary)]">{{ todo.count }}</span>
      </NuxtLink>
      <!-- 待办之后是钱：结算到手、能提出来的那部分 -->
      <NuxtLink
        data-testid="merchant-dashboard-available"
        to="/merchant/finance"
        class="flex flex-col gap-2 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] p-5 transition-colors hover:border-[var(--md-sys-color-primary)]"
      >
        <span class="text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('merchant.dashboard.available') }}</span>
        <span class="break-all text-3xl font-bold tabular-nums text-[var(--md-sys-color-primary)]">{{ moneyLabel(availableAmount, t) }}</span>
      </NuxtLink>
    </div>

    <nav class="flex flex-wrap gap-3">
      <NuxtLink
        data-testid="merchant-dashboard-products-link"
        to="/merchant/products"
        class="rounded-full border border-[var(--md-sys-color-outline-variant)] px-4 py-2 text-sm text-[var(--md-sys-color-on-surface)] transition-colors hover:border-[var(--md-sys-color-primary)]"
      >
        {{ t('merchant.nav.items.products') }}
      </NuxtLink>
      <NuxtLink
        data-testid="merchant-dashboard-orders-link"
        to="/merchant/orders"
        class="rounded-full border border-[var(--md-sys-color-outline-variant)] px-4 py-2 text-sm text-[var(--md-sys-color-on-surface)] transition-colors hover:border-[var(--md-sys-color-primary)]"
      >
        {{ t('merchant.nav.items.orders') }}
      </NuxtLink>
    </nav>
  </section>
</template>
