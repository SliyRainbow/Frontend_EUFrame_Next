<script setup lang="ts">
/**
 * 易支付回跳落地页（return_url）。
 *
 * 本地开发时易支付的异步通知打不到 localhost，生产环境回调也可能比回跳慢——
 * 所以进页先主动 payment/sync 查单补单，状态以 sync 结果为准，而不是信回跳参数。
 * 还是待支付时给用户一个「刷新状态」按钮再 sync 一次，而不是只能干等。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { definePageMeta, navigateTo, useI18n, useRoute, useRuntimeConfig } from '#imports'
import PageHeader from '../../../components/ui/PageHeader.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { ApiError } from '../../../services/http'
import { syncPayment } from '../../../features/commerce/api/order'
import type { Order } from '../../../features/commerce/model/order'

definePageMeta({ middleware: 'auth' })

const { t } = useI18n()
const route = useRoute()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
useSeo({ title: () => t('pages.payResult.title'), robots: 'noindex,nofollow' })

const rawOrderId = Array.isArray(route.query.orderId) ? route.query.orderId[0] : route.query.orderId
const orderId = typeof rawOrderId === 'string' ? rawOrderId.trim() : ''

const order = ref<Order | null>(null)
const syncing = ref(false)
/** 首次 sync 是否已完成：完成前按「确认中」展示，不能闪一下「异常」。 */
const synced = ref(false)
const queryFailed = ref(false)
const POLL_DELAYS_MS = [1_500, 3_000, 6_000]
let pollTimer: ReturnType<typeof setTimeout> | null = null
let unmounted = false

const resultState = computed<'success' | 'pending' | 'failed'>(() => {
  if (!orderId) return 'failed'
  const current = order.value
  if (!current) return 'pending'
  if (current.status === 'PAID' || current.status === 'SHIPPED' || current.status === 'FULFILLED') return 'success'
  if (current.status === 'PENDING_PAYMENT') return 'pending'
  return 'failed'
})

function clearPollTimer() {
  if (!pollTimer) return
  clearTimeout(pollTimer)
  pollTimer = null
}

async function sync(silent = false): Promise<boolean> {
  if (!orderId || syncing.value) return false
  clearPollTimer()
  syncing.value = true
  queryFailed.value = false
  try {
    order.value = await syncPayment(orderId, { apiBase })
    synced.value = true
    return true
  } catch (error) {
    // 查询失败不能伪装成「渠道未支付」，也不能提示买家重新付款。
    queryFailed.value = true
    if (error instanceof ApiError) error.silent = true
    if (!silent) {
      feedback.error(error instanceof Error ? error : t('pages.payResult.syncFailed'))
    }
    return false
  } finally {
    syncing.value = false
  }
}

function scheduleAutoSync(step = 0) {
  if (unmounted || step >= POLL_DELAYS_MS.length || resultState.value !== 'pending' || queryFailed.value) return
  clearPollTimer()
  pollTimer = setTimeout(async () => {
    pollTimer = null
    if (unmounted) return
    const ok = await sync(true)
    if (ok && resultState.value === 'pending') {
      scheduleAutoSync(step + 1)
    }
  }, POLL_DELAYS_MS[step])
}

onMounted(async () => {
  const ok = await sync()
  if (ok && resultState.value === 'pending') {
    scheduleAutoSync(0)
  }
})

onBeforeUnmount(() => {
  unmounted = true
  clearPollTimer()
})
</script>

<template>
  <div data-testid="pay-result-page">
    <PageHeader
      icon="i-lucide-badge-check"
      :title="t('pages.payResult.title')"
      :description="t('pages.payResult.description')"
    />

    <section
      class="mt-6 flex flex-col items-center gap-4 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface)] px-6 py-10 text-center"
    >
      <template v-if="resultState === 'success'">
        <UIcon name="i-lucide-check-circle-2" class="size-12 text-[var(--md-sys-color-primary)]" />
        <p data-testid="pay-result-success" class="text-lg font-bold text-[var(--md-sys-color-on-surface)]">
          {{ t('pages.payResult.success') }}
        </p>
        <p class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('pages.payResult.successHint') }}
        </p>
        <md-filled-button
          data-testid="pay-result-order-link"
          @click="navigateTo(`/account/orders/${order?.id ?? orderId}`)"
        >
          {{ t('pages.payResult.viewOrder') }}
        </md-filled-button>
      </template>

      <template v-else-if="resultState === 'pending'">
        <md-circular-progress v-if="syncing && !synced" indeterminate />
        <UIcon v-else name="i-lucide-hourglass" class="size-12 text-[var(--md-sys-color-on-surface-variant)]" />
        <p data-testid="pay-result-pending" class="text-lg font-bold text-[var(--md-sys-color-on-surface)]">
          {{ t(queryFailed ? 'pages.payResult.syncFailed' : 'pages.payResult.pending') }}
        </p>
        <p :data-testid="queryFailed ? 'pay-result-query-error' : undefined" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t(queryFailed ? 'pages.payResult.syncFailedHint' : 'pages.payResult.pendingHint') }}
        </p>
        <md-filled-tonal-button
          data-testid="pay-result-refresh"
          :disabled="syncing || undefined"
          @click="sync"
        >
          {{ syncing ? t('pages.payResult.refreshing') : t('pages.payResult.refresh') }}
        </md-filled-tonal-button>
      </template>

      <template v-else>
        <UIcon name="i-lucide-alert-circle" class="size-12 text-[var(--md-sys-color-error)]" />
        <p data-testid="pay-result-failed" class="text-lg font-bold text-[var(--md-sys-color-on-surface)]">
          {{ t('pages.payResult.failed') }}
        </p>
        <p class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('pages.payResult.failedHint') }}
        </p>
        <md-text-button data-testid="pay-result-back" @click="navigateTo('/account/orders')">
          {{ t('pages.payResult.backToOrders') }}
        </md-text-button>
      </template>
    </section>
  </div>
</template>
