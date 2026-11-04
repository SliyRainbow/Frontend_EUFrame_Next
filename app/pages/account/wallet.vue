<script setup lang="ts">
/**
 * 我的资产：余额卡 + 积分卡 + 余额/积分流水 tab。
 *
 * AccountShell 由父路由 /account 提供，本页只渲染右侧主区。
 *
 * 流水切换不重新拉接口的实现：
 * - 进页时一次性拉两组数据（balance / points）各 20 条
 * - 切 tab 时只是切换显示哪一组，不动网络
 * - 翻页时只拉当前 tab 那一组的下一页
 */
import { computed, onMounted, onScopeDispose, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import ModalDialog from '../../components/ui/ModalDialog.vue'
import WalletRechargeReceipt from '../../components/commerce/WalletRechargeReceipt.vue'
import PaginationBar from '../../components/shared/PaginationBar.vue'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSeo } from '../../composables/ui/useSeo'
import { fetchWalletHistory, type WalletTransactionType, type WalletTransactionVO } from '../../services/user/wallet'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { ApiError, type SpringPage } from '../../services/http'
import { createWalletRecharge, syncWalletRecharge, type WalletRecharge } from '../../features/commerce/api/wallet-recharge'
import { isZeroAmount, formatMoneyAmount } from '../../utils/amount'
import { rechargePayNoFromReturn } from '../../features/commerce/model/recharge-return'

definePageMeta({
  middleware: 'auth',
  key: route => route.path
})

const { t } = useI18n()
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

type WalletTab = 'BALANCE' | 'POINTS'

interface TabState {
  page: SpringPage<WalletTransactionVO> | null
  current: number
  pending: boolean
}

const PAGE_SIZE = 20
const tabs: { key: WalletTab, labelKey: string }[] = [
  { key: 'BALANCE', labelKey: 'account.wallet.tabs.balance' },
  { key: 'POINTS',  labelKey: 'account.wallet.tabs.points' }
]
const activeTab = ref<WalletTab>('BALANCE')

const states: Record<WalletTab, TabState> = {
  BALANCE: { page: null, current: 1, pending: false },
  POINTS:  { page: null, current: 1, pending: false }
}

const balanceState = ref<TabState>(states.BALANCE)
const pointsState = ref<TabState>(states.POINTS)

const currentState = computed(() => activeTab.value === 'BALANCE' ? balanceState.value : pointsState.value)
const items = computed(() => currentState.value.page?.content ?? [])
const totalPages = computed(() => currentState.value.page?.totalPages ?? 0)
const totalElements = computed(() => currentState.value.page?.totalElements ?? 0)
const pending = computed(() => currentState.value.pending)

async function loadTab(tab: WalletTab, page = 1) {
  if (!isAuthenticated.value) return false
  const ref$ = tab === 'BALANCE' ? balanceState : pointsState
  ref$.value = { ...ref$.value, current: page, pending: true }
  try {
    const result = await fetchWalletHistory(
      { page, size: PAGE_SIZE, type: tab },
      { apiBase }
    )
    ref$.value = { page: result, current: page, pending: false }
    return true
  } catch {
    ref$.value = { ...ref$.value, pending: false }
    return false
  }
}

function setTab(tab: WalletTab) {
  activeTab.value = tab
  // 首次切到这个 tab 才拉；之前拉过就直接展示缓存
  const state = tab === 'BALANCE' ? balanceState.value : pointsState.value
  if (!state.page && !state.pending) void loadTab(tab, 1)
}

function goToPage(page: number) {
  void loadTab(activeTab.value, page)
}

onMounted(() => {
  void loadTab('BALANCE', 1)
  void handleRechargeReturn()
})

// 提现/购买积分仍是占位（功能未上线，先告知"即将开放"）；充值已是真实流程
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
const rechargeAmount = ref('')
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
  // 回到标签页会触发会话重验证；丢弃旧请求后重新确认同一回跳单号，不能直接遗忘它。
  const expected = sessionKey.value
  queueMicrotask(() => {
    if (!rechargeScopeClosed && expected === sessionKey.value && isAuthenticated.value && !rechargeReceipt.value) {
      void handleRechargeReturn()
    }
  })
}, { flush: 'sync' })

/** 金额校验：大于 0、最多两位小数（分是最小单位，厘没人付得出来）。 */
const rechargeAmountValid = computed(() => {
  const value = rechargeAmount.value.trim()
  return /^\d+(\.\d{1,2})?$/.test(value) && !isZeroAmount(value)
})

/** Material Web 的输入事件取值；与站内其它表单页一致。 */
function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

async function confirmRecharge() {
  if (!rechargeAmountValid.value || rechargeSubmitting.value) return
  rechargeSubmitting.value = true
  try {
    const created = await createWalletRecharge(rechargeAmount.value.trim(), { apiBase })
    // payUrl 是服务端签好名的易支付外链：不解析不修改不过 safeUrl——
    // safeUrl 防的是 XSS 注入的不可信输入，这里的信任边界在后端（网关配置 + 签名）。
    window.location.assign(created.payUrl)
  } catch (error) {
    if (error instanceof ApiError) error.silent = true
    feedback.error(error instanceof Error ? error : t('account.wallet.recharge.failed'))
  } finally {
    rechargeSubmitting.value = false
  }
}

/**
 * 易支付回跳落地：新链接只有 payNo，兼容旧链接及网关原样带回的 HTML 实体。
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
      await router.replace({ query: {} })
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
  setTab('BALANCE')
  historySection.value?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}

const balanceDisplay = computed(() => {
  const v = profile.value?.balance
  if (v == null) return '0'
  const num = typeof v === 'string' ? Number(v) : v
  if (!Number.isFinite(num)) return '0'
  return Number.isInteger(num) ? String(num) : num.toFixed(2)
})

const pointsDisplay = computed(() => profile.value?.points ?? 0)

function formatAmount(type: WalletTransactionType, amount: string | number): string {
  const num = typeof amount === 'string' ? Number(amount) : amount
  const sign = num >= 0 ? '+' : ''
  if (type === 'BALANCE') {
    return `${sign}${num.toFixed(2)}`
  }
  return `${sign}${num}`
}

function amountTone(amount: string | number) {
  const num = typeof amount === 'string' ? Number(amount) : amount
  return num >= 0
    ? 'text-emerald-600 dark:text-emerald-300'
    : 'text-rose-600 dark:text-rose-300'
}

// 兼容旧导入（如果有人外部 watch profile，刷新数据）
watch(() => profile.value?.id, () => {
  if (!profile.value) return
  // 用户切换时重置缓存
  balanceState.value = { page: null, current: 1, pending: false }
  pointsState.value = { page: null, current: 1, pending: false }
  void loadTab(activeTab.value, 1)
})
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
      class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--md-sys-color-outline-variant)] p-4"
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
      <article class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div class="mb-2 text-sm text-slate-500 dark:text-slate-400">{{ t('account.wallet.summary.balance') }}</div>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="font-mono text-3xl font-black text-slate-900 dark:text-slate-100">¥ {{ balanceDisplay }}</div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="inline-flex h-8 items-center rounded-full border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              @click="showComingSoon"
            >
              {{ t('account.wallet.actions.withdraw') }}
            </button>
            <button
              type="button"
              data-testid="account-wallet-recharge"
              class="inline-flex h-8 items-center rounded-full bg-blue-600 px-3 text-sm font-semibold text-white transition hover:bg-blue-500 dark:bg-blue-300 dark:text-[var(--md-sys-color-on-primary)] dark:hover:bg-blue-200 dark:hover:text-[var(--md-sys-color-on-primary-container)]"
              @click="rechargeOpen = true"
            >
              {{ t('account.wallet.actions.recharge') }}
            </button>
          </div>
        </div>
      </article>

      <!-- 积分卡 -->
      <article class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div class="mb-2 text-sm text-slate-500 dark:text-slate-400">{{ t('account.wallet.summary.points') }}</div>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-coins" class="size-7 text-amber-500" />
            <div class="font-mono text-3xl font-black text-amber-500">{{ pointsDisplay }}</div>
          </div>
          <button
            type="button"
            class="inline-flex h-8 items-center rounded-full border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            @click="showComingSoon"
          >
            {{ t('account.wallet.actions.buyPoints') }}
          </button>
        </div>
        <p class="mt-2 text-xs text-slate-400">{{ t('account.wallet.pointsHint') }}</p>
      </article>
    </div>

    <!-- 流水：tab 切换不动主页面 -->
    <section ref="historySection" class="scroll-mt-5 rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900">
      <header class="flex items-center gap-6 border-b border-slate-100 px-5 dark:border-slate-800">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          :class="[
            'relative h-12 text-sm font-semibold transition',
            activeTab === tab.key
              ? 'text-blue-600 dark:text-blue-300'
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
          ]"
          @click="setTab(tab.key)"
        >
          {{ t(tab.labelKey) }}
          <span
            v-if="activeTab === tab.key"
            class="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-blue-600 dark:bg-blue-400"
          />
        </button>
      </header>

      <div class="p-5">
        <div v-if="pending && !items.length" class="py-16 text-center text-sm text-slate-400">{{ t('common.loading') }}</div>
        <div v-else-if="!items.length" class="flex flex-col items-center justify-center gap-3 py-16">
          <div class="grid size-32 place-items-center rounded-full bg-slate-50 text-slate-300 dark:bg-slate-800 dark:text-slate-600">
            <UIcon name="i-lucide-inbox" class="size-16" />
          </div>
          <p class="text-sm text-slate-400">{{ t('account.wallet.history.empty') }}</p>
        </div>
        <ul v-else class="divide-y divide-slate-100 dark:divide-slate-800">
          <li v-for="row in items" :key="row.id" class="flex items-center justify-between gap-3 py-3">
            <div class="min-w-0 flex-1">
              <div class="truncate text-sm text-slate-700 dark:text-slate-200">{{ row.description || '-' }}</div>
              <div class="mt-0.5 text-xs text-slate-400">{{ row.createTime }}</div>
            </div>
            <span :class="['shrink-0 font-mono text-sm font-bold tabular-nums', amountTone(row.amount)]">
              {{ formatAmount(row.type, row.amount) }}
            </span>
          </li>
        </ul>

        <div v-if="totalPages > 1" class="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
          <PaginationBar
            :current="currentState.current"
            :total-pages="totalPages"
            :total-elements="totalElements"
            :disabled="pending"
            @change="goToPage"
          />
        </div>
      </div>
    </section>

    <!-- "即将开放" toast -->
    <div
      v-if="toastMessage"
      class="pointer-events-none fixed inset-x-0 bottom-8 z-50 mx-auto w-fit rounded-md bg-slate-900 px-4 py-2 text-sm text-white dark:bg-slate-100 dark:text-slate-900"
    >
      {{ toastMessage }}
    </div>

    <!-- 充值对话框：金额校验通过后创建充值单并跳易支付 -->
    <ModalDialog
      :open="rechargeOpen"
      :title="t('account.wallet.recharge.title')"
      data-testid="account-wallet-recharge-dialog"
      @close="rechargeOpen = false"
    >
      <md-outlined-text-field
        class="w-full"
        data-testid="account-wallet-recharge-amount"
        type="number"
        step="0.01"
        min="0.01"
        :label="t('account.wallet.recharge.amount')"
        :supporting-text="t('account.wallet.recharge.amountHint')"
        :value="rechargeAmount"
        @input="rechargeAmount = valueFromEvent($event)"
      />
      <template #actions>
        <md-text-button @click="rechargeOpen = false">{{ t('common.cancel') }}</md-text-button>
        <md-filled-button
          data-testid="account-wallet-recharge-confirm"
          :disabled="!rechargeAmountValid || rechargeSubmitting || undefined"
          @click="confirmRecharge"
        >
          {{ t('account.wallet.recharge.confirm') }}
        </md-filled-button>
      </template>
    </ModalDialog>
  </section>
</template>
