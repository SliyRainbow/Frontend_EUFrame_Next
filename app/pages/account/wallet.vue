<script setup lang="ts">
import { submitPaymentForm } from '../../features/commerce/api/paymentSubmit'
import WalletRechargeDialog from '../../components/commerce/WalletRechargeDialog.vue'
import type { OnlinePaymentChannel } from '../../features/commerce/api/paymentChannels'

import EmptyState from '../../components/ui/EmptyState.vue'
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
/**
 * 钱包页面：组合资产概览、按会话隔离的流水和充值回执。
 * 按路由选择流水类型，首次仅加载当前标签；已加载标签的缓存仅在当前会话内复用。
 */
import { computed, onMounted, onScopeDispose, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import WalletRechargeReceipt from '../../components/commerce/WalletRechargeReceipt.vue'
import PaginationBar from '../../components/shared/PaginationBar.vue'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSeo } from '../../composables/ui/useSeo'
import type { WalletTransactionType } from '../../features/user/api/wallet'
import { useWalletHistory } from '../../composables/user/useWalletHistory'
import { useWalletNavigation } from '../../composables/user/useWalletNavigation'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { prefersReducedMotion } from '../../composables/ui/useReducedMotion'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { ApiError } from '../../services/http'
import { formatBusinessDateTime } from '../../utils/dateTime'
import { createWalletRecharge, syncWalletRecharge, type WalletRecharge } from '../../features/commerce/api/walletRecharge'
import { formatMoneyAmount, formatIntegerAmount, normalizeAmount, compareAmounts } from '../../utils/amount'
import { rechargePayNoFromReturn } from '../../features/commerce/model/rechargeReturn'

definePageMeta({
  middleware: 'auth',
  key: route => route.path
})

const { t, locale } = useI18n()
const { profile, refresh: refreshProfile } = useCurrentUserProfile()
const { isAuthenticated, sessionKey, currentUser } = useAuthSession()
const feedback = useFeedback()
const route = useRoute()
const router = useRouter()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined

useSeo({
  title: () => t('seo.account.wallet'),
  robots: 'noindex,follow'
})

const tabs: { key: WalletTransactionType, labelKey: string }[] = [
  { key: 'BALANCE', labelKey: 'account.wallet.tabs.balance' },
  { key: 'POINTS',  labelKey: 'account.wallet.tabs.points' }
]
const { activeTab: selectedTab, openWallet } = useWalletNavigation()
const { activeTab, currentState, items, totalPages, totalElements, pending,
  error: historyError, loadTab, goToPage } = useWalletHistory(selectedTab)
const rechargeRequests = useRequestScope(sessionKey)

onMounted(() => {
  void handleRechargeReturn()
})

// 普通用户提现和积分购买尚未开放；商户提现使用独立经营流程。
const toastMessage = ref<string | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | null = null
function showComingSoon() {
  toastMessage.value = t('account.wallet.comingSoon')
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toastMessage.value = null }, 2400)
}

// ---------------------------------------------------------------------------
// 余额充值：金额对话框 → 创建充值单 → 跳易支付；回跳后主动 sync 查单补单
// ---------------------------------------------------------------------------

const rechargeOpen = ref(false)
const rechargeSubmitting = ref(false)
const pendingRechargePayNo = ref<string | null>(null)
const rechargeSyncing = ref(false)
const rechargeSyncFailed = ref(false)
const rechargeReceipt = ref<WalletRecharge | null>(null)
const receiptRefreshing = ref(false)
const receiptRefreshFailed = ref(false)
const historySection = ref<HTMLElement | null>(null)
let rechargeController: AbortController | null = null
let rechargeRetryTimer: ReturnType<typeof setTimeout> | null = null
let rechargeRetries = 0
let receiptUserId: string | null = null
let rechargeScopeClosed = false
const RECHARGE_CONFIRM_DELAYS = [1500, 3000, 6000] as const

function stopRechargeRetry() {
  if (rechargeRetryTimer) clearTimeout(rechargeRetryTimer)
  rechargeRetryTimer = null
}

onScopeDispose(() => {
  rechargeScopeClosed = true
  rechargeController?.abort()
  stopRechargeRetry()
  if (toastTimer) clearTimeout(toastTimer)
})

watch(sessionKey, () => {
  rechargeOpen.value = false
  rechargeSubmitting.value = false
  rechargeController?.abort()
  rechargeController = null
  stopRechargeRetry()
  pendingRechargePayNo.value = null
  rechargeSyncing.value = false
  rechargeSyncFailed.value = false
  if (!isAuthenticated.value || receiptUserId !== currentUser.value?.id) {
    rechargeReceipt.value = null
    receiptUserId = null
  }
  receiptRefreshing.value = false
  receiptRefreshFailed.value = false
  // 真正换会话后，丢弃旧请求并重新确认同一回跳单号，不能直接遗忘它。
  const expected = sessionKey.value
  queueMicrotask(() => {
    if (!rechargeScopeClosed && expected === sessionKey.value && isAuthenticated.value && !rechargeReceipt.value) {
      void handleRechargeReturn()
    }
  })
}, { flush: 'sync' })

async function confirmRecharge(amount: string, channel: OnlinePaymentChannel) {
  if (!isAuthenticated.value || rechargeSubmitting.value) return
  const request = rechargeRequests.begin(true)
  rechargeSubmitting.value = true
  try {
    const created = await createWalletRecharge(amount, channel, { apiBase, signal: request.signal })
    if (!request.current()) return
    // The browser POSTs signed fields unchanged using native form encoding.
    submitPaymentForm(created.payment)
  } catch (error) {
    if (error instanceof ApiError) error.silent = true
    if (!request.current()) return
    feedback.error(error instanceof Error ? error : t('account.wallet.recharge.failed'))
  } finally {
    if (request.current()) rechargeSubmitting.value = false
    request.finish()
  }
}

/**
 * 易支付回跳后按商户单号查询充值状态。
 * 本地开发时异步通知打不到 localhost，这是确认充值结果的关键路径。
 * 确认成功前保留单号，刷新和重试仍能继续同一笔充值，不会创建新的充值单。
 */
async function handleRechargeReturn() {
  const payNo = rechargePayNoFromReturn(route.query)
  if (!payNo) return
  pendingRechargePayNo.value = payNo
  if (isAuthenticated.value) await confirmRechargePayment()
}

async function confirmRechargePayment(automatic = false) {
  const payNo = pendingRechargePayNo.value
  if (!payNo || rechargeSyncing.value) return
  stopRechargeRetry()
  if (!automatic) rechargeRetries = 0
  const controller = new AbortController()
  rechargeController = controller
  rechargeSyncing.value = true
  rechargeSyncFailed.value = false
  try {
    const result = await syncWalletRecharge(payNo, { apiBase, signal: controller.signal })
    if (controller.signal.aborted) return
    if (result.status === 'PAID') {
      // 入账已确认，应立即显示回执；资料刷新失败不能把已到账又说成失败。
      rechargeReceipt.value = result
      receiptUserId = currentUser.value?.id ?? null
      pendingRechargePayNo.value = null
      rechargeOpen.value = false
      feedback.success({
        title: t('account.wallet.recharge.received'),
        description: t('account.wallet.recharge.receivedAmount', { amount: formatMoneyAmount(result.amount) })
      })
      await refreshReceiptBalance()
      if (controller.signal.aborted) return
      await router.replace({ query: activeTab.value === 'POINTS' ? { tab: 'points' } : {} })
    } else if (result.status === 'CREATED') {
      if (!automatic) feedback.info(t('account.wallet.recharge.pending'))
      // 渠道状态短暂滞后时有界确认；达到上限仍保留手动刷新及回跳单号。
      const delay = RECHARGE_CONFIRM_DELAYS[rechargeRetries++]
      if (delay !== undefined) {
        rechargeRetryTimer = setTimeout(() => {
          rechargeRetryTimer = null
          void confirmRechargePayment(true)
        }, delay)
      }
    } else {
      rechargeSyncFailed.value = true
      feedback.error(t('account.wallet.recharge.failed'))
    }
  } catch (error) {
    if (error instanceof ApiError) error.silent = true
    if (controller.signal.aborted) return
    rechargeSyncFailed.value = true
    feedback.error(t('account.wallet.recharge.syncFailed'))
  } finally {
    if (rechargeController === controller) rechargeSyncing.value = false
  }
}

async function refreshReceiptBalance() {
  if (receiptRefreshing.value || !rechargeReceipt.value) return
  const controller = rechargeController
  receiptRefreshing.value = true
  receiptRefreshFailed.value = false
  const results = await Promise.allSettled([refreshProfile(), loadTab('BALANCE', 1)])
  if (controller?.signal.aborted) return
  receiptRefreshFailed.value = results.some(result => result.status === 'rejected'
    || (result.status === 'fulfilled' && result.value === false))
  receiptRefreshing.value = false
}

function viewRechargeHistory() {
  void openWallet('BALANCE')
  historySection.value?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
}

const balanceDisplay = computed(() => formatMoneyAmount(profile.value?.balance ?? '0').replace(/\.00$/, ''))
const pointsDisplay = computed(() => formatIntegerAmount(profile.value?.points ?? '0'))

function formatAmount(type: WalletTransactionType, amount: string | number): string {
  const value = type === 'BALANCE' ? formatMoneyAmount(amount) : formatIntegerAmount(amount)
  return value === '—' || value.startsWith('-') ? value : `+${value}`
}

function amountTone(amount: string | number) {
  const value = normalizeAmount(amount)
  const sign = value === null ? null : compareAmounts(value, '0')
  if (sign === null) return 'text-slate-500'
  return sign >= 0
    ? 'text-emerald-600 dark:text-emerald-300'
    : 'text-rose-600 dark:text-rose-300'
}

</script>

<template>
  <section data-testid="account-wallet" class="space-y-4">
    <WalletRechargeReceipt
      v-if="rechargeReceipt"
      :recharge="rechargeReceipt"
      :refreshing="receiptRefreshing"
      :refresh-failed="receiptRefreshFailed"
      @dismiss="rechargeReceipt = null"
      @refresh="refreshReceiptBalance"
      @view-history="viewRechargeHistory"
    />
    <div
      v-if="pendingRechargePayNo"
      data-testid="account-wallet-recharge-status"
      role="status"
      class="flex flex-wrap items-center justify-between gap-3 rounded-xl p-4"
    >
      <p class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
        {{ t(rechargeSyncFailed ? 'account.wallet.recharge.syncFailed' : 'account.wallet.recharge.pending') }}
      </p>
      <md-filled-tonal-button
        data-testid="account-wallet-recharge-retry"
        :disabled="rechargeSyncing || undefined"
        @click="confirmRechargePayment()"
      >
        {{ t(rechargeSyncing ? 'account.wallet.recharge.refreshing' : 'account.wallet.recharge.refresh') }}
      </md-filled-tonal-button>
    </div>
    <!-- 顶部两张操作卡 -->
    <div class="grid gap-4 sm:grid-cols-2">
      <!-- 余额卡 -->
      <article class="ef-account-panel p-5">
        <div class="mb-2 text-sm text-slate-500 dark:text-slate-400">{{ t('account.wallet.summary.balance') }}</div>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="font-mono text-3xl font-black text-slate-900 dark:text-slate-100">¥ {{ balanceDisplay }}</div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="inline-flex h-8 items-center rounded-full bg-[var(--ef-content-card-surface)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-surface)] transition hover:bg-[var(--md-sys-color-surface-container-high)]"
              @click="showComingSoon"
            >
              {{ t('account.wallet.actions.withdraw') }}
            </button>
            <button
              type="button"
              data-testid="account-wallet-recharge"
              class="inline-flex h-8 items-center rounded-full bg-[var(--md-sys-color-primary)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-primary)] transition hover:opacity-90"
              @click="rechargeOpen = true"
            >
              {{ t('account.wallet.actions.recharge') }}
            </button>
          </div>
        </div>
      </article>

      <!-- 积分卡 -->
      <article class="ef-account-panel p-5">
        <div class="mb-2 text-sm text-slate-500 dark:text-slate-400">{{ t('account.wallet.summary.points') }}</div>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-coins" class="size-7 text-amber-500" />
            <div class="font-mono text-3xl font-black text-amber-500">{{ pointsDisplay }}</div>
          </div>
          <button
            type="button"
            class="inline-flex h-8 items-center rounded-full bg-[var(--ef-content-card-surface)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-surface)] transition hover:bg-[var(--md-sys-color-surface-container-high)]"
            @click="showComingSoon"
          >
            {{ t('account.wallet.actions.buyPoints') }}
          </button>
        </div>
        <p class="mt-2 text-xs text-slate-400">{{ t('account.wallet.pointsHint') }}</p>
      </article>
    </div>

    <!-- 余额记录包含充值状态，积分记录按需加载。 -->
    <section ref="historySection" class="ef-account-panel scroll-mt-5 overflow-hidden">
      <header class="flex items-center gap-6 border-b border-slate-100 px-5 dark:border-slate-800">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          :data-testid="`wallet-tab-${tab.key.toLowerCase()}`"
          :aria-pressed="activeTab === tab.key"
          :class="[
            'relative h-12 text-sm font-semibold transition',
            activeTab === tab.key
              ? 'text-blue-600 dark:text-blue-300'
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
          ]"
          @click="openWallet(tab.key)"
        >
          {{ t(tab.labelKey) }}
          <span
            v-if="activeTab === tab.key"
            class="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-blue-600 dark:bg-blue-400"
          />
        </button>
        <span
          v-if="totalElements > 0"
          class="ml-auto rounded-full bg-[var(--ef-content-card-surface)] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ totalElements }}
        </span>
      </header>

      <div class="px-5 py-3.5">
        <LoadErrorState v-if="historyError" data-testid="wallet-history-error" compact :message="t('account.wallet.history.loadFailed')" @retry="loadTab(activeTab, currentState.current)" />
        <div v-else-if="(!currentState.page || pending) && !items.length" data-testid="wallet-history-skeleton" class="space-y-2.5 py-0.5" aria-hidden="true">
          <div v-for="item in 4" :key="item" class="ef-shimmer h-14 rounded-xl" />
        </div>
        <EmptyState v-else-if="!items.length" plain icon="i-lucide-wallet" :message="t('account.wallet.history.empty')" />
        <ul v-else data-testid="wallet-records" class="divide-y divide-slate-100 dark:divide-slate-800">
          <li v-for="row in items" :key="row.id" :data-testid="`wallet-record-${row.id}`" class="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <div class="min-w-0 flex-1">
              <div class="truncate text-sm font-medium text-[var(--md-sys-color-on-surface)]">{{ row.recharge ? t('account.wallet.recharge.record') : row.description || '-' }}</div>
              <p v-if="row.recharge" class="mt-0.5 break-all text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ row.recharge.payNo }} · {{ t(`account.wallet.rechargeHistory.status.${row.recharge.status}`) }}</p>
              <div class="mt-0.5 text-xs tabular-nums text-slate-400">{{ formatBusinessDateTime(row.createTime, locale) }}</div>
            </div>
            <span :class="['shrink-0 font-mono text-sm font-bold tabular-nums', row.amount === null ? 'text-slate-500' : amountTone(row.amount)]">
              {{ row.amount === null ? formatMoneyAmount(row.recharge?.amount ?? '0') : formatAmount(row.type, row.amount) }}
            </span>
          </li>
        </ul>
      </div>

      <footer
        v-if="totalPages > 1"
        class="border-t border-slate-100 bg-[var(--ef-content-card-surface)]/45 px-5 py-3 dark:border-slate-800"
      >
        <PaginationBar
          embedded
          :current="currentState.current"
          :total-pages="totalPages"
          :total-elements="totalElements"
          :disabled="pending"
          @change="goToPage"
        />
      </footer>
    </section>

    <!-- "即将开放" toast -->
    <div
      v-if="toastMessage"
      class="pointer-events-none fixed inset-x-0 bottom-8 z-50 mx-auto w-fit rounded-md bg-slate-900 px-4 py-2 text-sm text-white dark:bg-slate-100 dark:text-slate-900"
    >
      {{ toastMessage }}
    </div>

    <WalletRechargeDialog
      :open="rechargeOpen" :busy="rechargeSubmitting" @close="rechargeOpen = false" @confirm="confirmRecharge"
    />
  </section>
</template>
