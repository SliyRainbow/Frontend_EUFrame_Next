<script setup lang="ts">
/**
 * 商户平台 · 资金：一页讲清楚「我的钱」——结算到手多少、能提多少、打到哪个账户、提过的钱走到了哪一步。
 *
 * 首屏三样一起取（资金概况、收款账户、提现规则）：「申请提现」亮不亮要三样都在才判得了，只按 model 的
 * withdrawalBlocker 判，置灰时就地说明原因（没账户时给「去设置」）。记录区两个标签各自分页、各自取：
 * 提现记录（排队中的可以撤回，要二次确认；打款中的说明不能撤回）与结算记录（订单号链到订单详情），
 * 结算记录第一次点开才取。
 *
 * 店铺被暂停或关闭照常能看、能提现（后端不按店铺状态拦），所以这一页不按 active 收起任何操作；
 * 通用的停用提示说「只能查看」，摆在这里会误导，换成一句「资金不受影响」。
 *
 * 申请、撤回之后重拉概况与提现记录；后端说页面过时（409，或下限刚被调高）时关掉对话框，
 * 三样与提现记录一起重拉，后端的说法由全局错误钩子提示。
 */
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { definePageMeta, useI18n, useRuntimeConfig } from '#imports'
import EmptyState from '../../components/content/common/EmptyState.vue'
import MerchantPayoutAccountForm from '../../components/merchant/MerchantPayoutAccountForm.vue'
import MerchantSettlementRecord from '../../components/merchant/MerchantSettlementRecord.vue'
import MerchantWithdrawalDialog from '../../components/merchant/MerchantWithdrawalDialog.vue'
import MerchantWithdrawalRecord from '../../components/merchant/MerchantWithdrawalRecord.vue'
import PaginationBar from '../../components/shared/PaginationBar.vue'
import ModalDialog from '../../components/ui/ModalDialog.vue'
import { useMerchantWorkspace } from '../../composables/commerce/useMerchantWorkspace'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSeo } from '../../composables/ui/useSeo'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { ApiError } from '../../services/http'
import {
  cancelWithdrawal,
  fetchPayoutAccount,
  fetchSettlements,
  fetchSettlementSummary,
  fetchWithdrawalPolicy,
  fetchWithdrawals,
  isWithdrawalStale,
  type MerchantFinancePage
} from '../../features/commerce/api/merchant-finance'
import {
  withdrawalBlocker,
  type MerchantFunds,
  type PayoutAccount,
  type Withdrawal,
  type WithdrawalPolicy
} from '../../features/commerce/model/settlement'
import {
  moneyLabel,
  payoutMethodLabel,
  pointsLabel
} from '../../features/commerce/presentation/merchant-finance'

definePageMeta({ layout: 'merchant', middleware: ['merchant'] })

const { t } = useI18n()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const merchant = useMerchantWorkspace()
const { sessionKey, isAuthenticated } = useAuthSession()
const overviewRequests = useRequestScope(sessionKey)
const fundRequests = useRequestScope(sessionKey)
const writes = useRequestScope(sessionKey)

const PAGE = 'merchant.finance'
const PAGE_SIZE = 20

// ---------------------------------------------------------------------------
// 首屏三样：资金概况、收款账户、提现规则
// ---------------------------------------------------------------------------

const funds = ref<MerchantFunds | null>(null)
const account = ref<PayoutAccount | null>(null)
const policy = ref<WithdrawalPolicy | null>(null)
/** 三样都取到过。首屏判据用它而不是 pending（SSR 阶段 onMounted 还没跑，与站内其它列表同一约定）。 */
const overviewLoaded = ref(false)
/** 首屏没取到：给重试，而不是一直停在骨架上，更不能把「查不到」显示成「还没设收款账户」。 */
const overviewFailed = ref(false)

async function loadOverview() {
  const request = overviewRequests.begin(true)
  const fundsRequest = fundRequests.begin(true)
  if (!request.current()) return
  overviewFailed.value = false
  try {
    const [nextFunds, nextAccount, nextPolicy] = await Promise.all([
      fetchSettlementSummary({ apiBase, signal: fundsRequest.signal }),
      fetchPayoutAccount({ apiBase, signal: request.signal }),
      fetchWithdrawalPolicy({ apiBase, signal: request.signal })
    ])
    if (!request.current()) return
    if (fundsRequest.current()) funds.value = nextFunds
    account.value = nextAccount
    policy.value = nextPolicy
    overviewLoaded.value = true
  } catch (error) {
    // 全局错误钩子已提示；已经有数时留着旧的，首屏取不到才给重试
    if (request.current()) overviewFailed.value = !overviewLoaded.value
    else if (error instanceof ApiError) error.silent = true
  } finally {
    request.finish()
    fundsRequest.finish()
  }
}

/** 申请、撤回之后变的只有钱的数，收款账户与提现规则不用重取。 */
async function refreshFunds() {
  const request = fundRequests.begin(true)
  if (!request.current()) return
  try {
    const result = await fetchSettlementSummary({ apiBase, signal: request.signal })
    if (request.current()) funds.value = result
  } catch (error) {
    // 全局错误钩子已提示；留着旧的数
    if (!request.current() && error instanceof ApiError) error.silent = true
  } finally {
    request.finish()
  }
}

/** 「申请提现」置灰的原因：只按 model 判；三样没取齐时不判，按钮也不亮。 */
const blocker = computed(() => funds.value && policy.value
  ? withdrawalBlocker(account.value, funds.value, policy.value)
  : null)

const canApply = computed(() => overviewLoaded.value && funds.value !== null && policy.value !== null
  && blocker.value === null)

const blockerMessage = computed(() => blocker.value
  ? t(`${PAGE}.blocker.${blocker.value}`, { min: moneyLabel(policy.value?.minAmount ?? null, t) })
  : null)

/** 店铺被暂停或关闭：说清楚资金不受影响（通用的停用提示说「只能查看」，在这一页会误导）。 */
const shopNotice = computed(() => merchant.suspended.value
  ? t(`${PAGE}.shopNotice.${merchant.canFulfilOrders.value ? 'suspended' : 'closed'}`)
  : null)

// ---------------------------------------------------------------------------
// 记录：提现与结算，各自分页、各自取
// ---------------------------------------------------------------------------

/** 一个分页列表的状态；两个标签各一份，互不牵连。页码对外 1 起。 */
function pagedRecords<T>(fetchPage: (page: number, signal: AbortSignal) => Promise<MerchantFinancePage<T>>) {
  const requests = useRequestScope(sessionKey)
  const items = shallowRef<T[]>([])
  const page = ref(1)
  const totalPages = ref(0)
  const totalElements = ref(0)
  /** 取到过：首屏判据（理由同 overviewLoaded）。 */
  const loaded = ref(false)
  /** 还没取到过就失败了：给重试。取到过之后翻页失败就留着上一页。 */
  const failed = ref(false)
  const pending = ref(false)
  watch(sessionKey, () => {
    items.value = []
    page.value = 1
    totalPages.value = totalElements.value = 0
    loaded.value = failed.value = pending.value = false
  }, { flush: 'sync' })

  async function load(next: number = page.value) {
    const request = requests.begin(true)
    if (!request.current()) return
    pending.value = true
    failed.value = false
    try {
      const result = await fetchPage(next, request.signal)
      if (!request.current()) return
      items.value = result.content
      page.value = next
      totalPages.value = result.totalPages
      totalElements.value = result.totalElements
      loaded.value = true
    } catch (error) {
      // 全局错误钩子已提示
      if (request.current()) failed.value = !loaded.value
      else if (error instanceof ApiError) error.silent = true
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  return { items, page, totalPages, totalElements, loaded, failed, pending, load }
}

const withdrawals = pagedRecords((page, signal) => fetchWithdrawals({ page, size: PAGE_SIZE }, { apiBase, signal }))
const settlements = pagedRecords((page, signal) => fetchSettlements({ page, size: PAGE_SIZE }, { apiBase, signal }))

type RecordTab = 'withdrawals' | 'settlements'
/** 顺序即标签顺序：店主来这一页多半是为了提现，提现记录在前。 */
const RECORD_TABS: RecordTab[] = ['withdrawals', 'settlements']
const activeTab = ref<RecordTab>('withdrawals')
const activeTabIndex = computed(() => RECORD_TABS.indexOf(activeTab.value))

/** 换标签：第一次点开才取，之后切回来看的是上次那一页。 */
function showTab(tab: RecordTab) {
  activeTab.value = tab
  const records = tab === 'withdrawals' ? withdrawals : settlements
  if (!records.loaded.value && !records.pending.value) void records.load(1)
}

/** md-tabs 只在 change 事件的 target 上暴露新下标，没有受控 value。 */
function onTabChange(event: Event) {
  const index = (event.target as EventTarget & { activeTabIndex?: number }).activeTabIndex ?? 0
  const next = RECORD_TABS[index]
  if (next && next !== activeTab.value) showTab(next)
}

// ---------------------------------------------------------------------------
// 收款账户、申请提现、撤回
// ---------------------------------------------------------------------------

const accountFormOpen = ref(false)
const withdrawalOpen = ref(false)
/** 正在确认撤回的那一笔。 */
const cancelling = ref<Withdrawal | null>(null)
const cancelBusy = ref(false)
watch(sessionKey, () => {
  funds.value = account.value = policy.value = null
  overviewLoaded.value = overviewFailed.value = accountFormOpen.value = withdrawalOpen.value = cancelBusy.value = false
  cancelling.value = null
  activeTab.value = 'withdrawals'
}, { flush: 'sync' })
watch(sessionKey, () => {
  if (isAuthenticated.value) { void loadOverview(); void withdrawals.load(1) }
})

function onAccountSaved(saved: PayoutAccount) {
  overviewRequests.invalidate()
  account.value = saved
  accountFormOpen.value = false
}

/** 申请成功：新的一笔排在提现记录第一页最上面，切过去让店主看见；可提现跟着变。 */
async function onWithdrawalSubmitted() {
  withdrawalOpen.value = false
  activeTab.value = 'withdrawals'
  await Promise.all([refreshFunds(), withdrawals.load(1)])
}

/** 后端说页面过时了（已有一笔在处理、可提现不够、下限刚调高……）：关掉对话框，三样与提现记录一起重拉。 */
function onWithdrawalStale() {
  withdrawalOpen.value = false
  void loadOverview()
  void withdrawals.load(1)
}

async function confirmCancel() {
  const target = cancelling.value
  if (!target || cancelBusy.value) return
  const request = writes.begin()
  if (!request.current()) return
  cancelBusy.value = true
  try {
    await cancelWithdrawal(target.id, { apiBase, signal: request.signal })
    if (!request.current()) return
    feedback.success(t(`${PAGE}.withdrawals.cancel.done`))
    cancelling.value = null
    await Promise.all([refreshFunds(), withdrawals.load()])
  } catch (error) {
    if (!request.current()) {
      if (error instanceof ApiError) error.silent = true
      return
    }
    // 平台刚开始打款（409 processing）或已经办结：页面过时了，重拉之后撤回按钮跟着收起
    if (isWithdrawalStale(error)) {
      cancelling.value = null
      void loadOverview()
      void withdrawals.load()
    }
  } finally {
    if (request.current()) cancelBusy.value = false
    request.finish()
  }
}

onMounted(() => {
  void loadOverview()
  void withdrawals.load(1)
})

useSeo({ title: () => t(`${PAGE}.title`), robots: 'noindex,nofollow' })
</script>

<template>
  <section data-testid="merchant-finance-page" class="space-y-5">
    <header class="space-y-1.5">
      <h1 class="text-xl font-bold text-[var(--md-sys-color-on-surface)]">{{ t(`${PAGE}.title`) }}</h1>
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.description`) }}</p>
    </header>

    <!-- 店铺被暂停或关闭：资金不受影响。不用通用的停用提示——它说「只能查看」 -->
    <p
      v-if="shopNotice"
      data-testid="merchant-finance-shop-notice"
      :data-restriction="merchant.canFulfilOrders.value ? 'suspended' : 'closed'"
      class="rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-high)] px-4 py-3 text-sm leading-relaxed text-[var(--md-sys-color-on-surface)]"
    >
      {{ shopNotice }}
    </p>

    <div
      v-if="!overviewLoaded && overviewFailed"
      role="alert"
      data-testid="merchant-finance-overview-failed"
      class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] p-4 text-sm"
    >
      <span class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.loadFailed`) }}</span>
      <md-filled-tonal-button data-testid="merchant-finance-overview-retry" @click="loadOverview">{{ t(`${PAGE}.retry`) }}</md-filled-tonal-button>
    </div>

    <div
      v-else-if="!overviewLoaded || !funds"
      data-testid="merchant-finance-skeleton"
      class="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
      aria-hidden="true"
    >
      <div class="ef-shimmer h-60 rounded-[var(--md-sys-shape-large)]" />
      <div class="ef-shimmer h-60 rounded-[var(--md-sys-shape-large)]" />
    </div>

    <div v-else class="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <!-- 资金概况：可提现最醒目，其次提现中、已提现、待结算，累计数是次要信息 -->
      <section
        data-testid="merchant-finance-overview"
        aria-labelledby="merchant-finance-overview-heading"
        class="space-y-4 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-low)] p-5"
      >
        <h2 id="merchant-finance-overview-heading" class="sr-only">{{ t(`${PAGE}.overview.title`) }}</h2>
        <div class="flex flex-wrap items-end justify-between gap-4">
          <div class="min-w-0 space-y-1">
            <p class="text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.overview.available`) }}</p>
            <p data-testid="merchant-finance-available" class="break-all text-4xl font-bold tabular-nums text-[var(--md-sys-color-primary)]">
              {{ moneyLabel(funds.availableAmount, t) }}
            </p>
          </div>
          <md-filled-button data-testid="merchant-finance-apply" :disabled="!canApply || undefined" @click="withdrawalOpen = true">
            {{ t(`${PAGE}.apply`) }}
          </md-filled-button>
        </div>
        <div
          v-if="blockerMessage"
          data-testid="merchant-finance-blocker"
          :data-blocker="blocker"
          class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[var(--md-sys-color-on-surface-variant)]"
        >
          <UIcon name="i-lucide-info" class="size-4 shrink-0" />
          <span class="min-w-0">{{ blockerMessage }}</span>
          <md-text-button
            v-if="blocker === 'accountMissing'"
            data-testid="merchant-finance-blocker-account"
            @click="accountFormOpen = true"
          >
            {{ t(`${PAGE}.goToAccount`) }}
          </md-text-button>
        </div>

        <dl class="grid gap-3 border-t border-[var(--md-sys-color-outline-variant)] pt-4 sm:grid-cols-3">
          <div data-testid="merchant-finance-withdrawing">
            <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.overview.withdrawing`) }}</dt>
            <dd class="text-lg font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">{{ moneyLabel(funds.withdrawingAmount, t) }}</dd>
          </div>
          <div data-testid="merchant-finance-withdrawn">
            <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.overview.withdrawn`) }}</dt>
            <dd class="text-lg font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">{{ moneyLabel(funds.withdrawnAmount, t) }}</dd>
          </div>
          <div data-testid="merchant-finance-pending">
            <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.overview.pending`) }}</dt>
            <dd class="text-lg font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">{{ moneyLabel(funds.pendingAmount, t) }}</dd>
            <dd v-if="funds.pendingPoints > 0" class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(`${PAGE}.overview.pendingPoints`, { points: funds.pendingPoints }) }}
            </dd>
          </div>
        </dl>

        <dl data-testid="merchant-finance-settled" class="grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2 xl:grid-cols-4">
          <div>
            <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.overview.settledNet`) }}</dt>
            <dd class="tabular-nums text-[var(--md-sys-color-on-surface)]">{{ moneyLabel(funds.settledNetAmount, t) }}</dd>
          </div>
          <div>
            <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.overview.settledCommission`) }}</dt>
            <dd class="tabular-nums text-[var(--md-sys-color-on-surface)]">{{ moneyLabel(funds.settledCommissionAmount, t) }}</dd>
          </div>
          <div>
            <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.overview.settledPoints`) }}</dt>
            <dd class="tabular-nums text-[var(--md-sys-color-on-surface)]">{{ pointsLabel(funds.settledPoints, t) }}</dd>
          </div>
          <div>
            <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.overview.settledOrders`) }}</dt>
            <dd class="tabular-nums text-[var(--md-sys-color-on-surface)]">{{ t(`${PAGE}.overview.settledOrdersValue`, { count: funds.settledOrders }) }}</dd>
          </div>
        </dl>

        <p data-testid="merchant-finance-rule" class="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.rule`) }}</p>
      </section>

      <!-- 收款账户：只有打码后的样子 -->
      <section
        data-testid="merchant-finance-account"
        aria-labelledby="merchant-finance-account-heading"
        class="space-y-3 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] p-5"
      >
        <header class="flex items-start justify-between gap-3">
          <div class="min-w-0 space-y-0.5">
            <h2 id="merchant-finance-account-heading" class="text-base font-semibold text-[var(--md-sys-color-on-surface)]">
              {{ t(`${PAGE}.account.title`) }}
            </h2>
            <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.account.hint`) }}</p>
          </div>
          <md-outlined-button data-testid="merchant-finance-account-edit" @click="accountFormOpen = true">
            {{ account ? t(`${PAGE}.account.edit`) : t(`${PAGE}.account.set`) }}
          </md-outlined-button>
        </header>

        <dl v-if="account" data-testid="merchant-finance-account-details" class="space-y-2 text-sm">
          <div class="flex items-baseline justify-between gap-3">
            <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.account.method`) }}</dt>
            <dd class="min-w-0 break-words text-right text-[var(--md-sys-color-on-surface)]">{{ payoutMethodLabel(account.method, t) }}</dd>
          </div>
          <div class="flex items-baseline justify-between gap-3">
            <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.account.holderName`) }}</dt>
            <dd class="min-w-0 break-words text-right text-[var(--md-sys-color-on-surface)]">{{ account.holderName }}</dd>
          </div>
          <div class="flex items-baseline justify-between gap-3">
            <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.account.accountNo`) }}</dt>
            <dd class="min-w-0 break-words text-right font-mono text-[var(--md-sys-color-on-surface)]">{{ account.accountMask }}</dd>
          </div>
          <div v-if="account.bankName" class="flex items-baseline justify-between gap-3">
            <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.account.bankName`) }}</dt>
            <dd class="min-w-0 break-words text-right text-[var(--md-sys-color-on-surface)]">{{ account.bankName }}</dd>
          </div>
        </dl>
        <p
          v-else
          data-testid="merchant-finance-account-empty"
          class="rounded-[var(--md-sys-shape-medium)] bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
        >
          {{ t(`${PAGE}.account.empty`) }}
        </p>
      </section>
    </div>

    <!-- 记录：提现与结算，各自分页 -->
    <section data-testid="merchant-finance-records" class="space-y-4">
      <md-tabs
        data-testid="merchant-finance-tabs"
        class="[--md-secondary-tab-container-color:transparent]"
        :active-tab-index="activeTabIndex"
        :aria-label="t(`${PAGE}.records.label`)"
        @change="onTabChange"
      >
        <md-secondary-tab
          v-for="tab in RECORD_TABS"
          :key="tab"
          :data-testid="`merchant-finance-tab-${tab}`"
          :active="tab === activeTab || undefined"
        >
          {{ t(`${PAGE}.records.${tab}`) }}
        </md-secondary-tab>
      </md-tabs>

      <div v-if="activeTab === 'withdrawals'" data-testid="merchant-finance-withdrawals" class="space-y-3">
        <div
          v-if="withdrawals.failed.value"
          role="alert"
          data-testid="merchant-finance-withdrawals-failed"
          class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] p-4 text-sm"
        >
          <span class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.records.loadFailed`) }}</span>
          <md-filled-tonal-button
            data-testid="merchant-finance-withdrawals-retry"
            :disabled="withdrawals.pending.value || undefined"
            @click="withdrawals.load(1)"
          >
            {{ t(`${PAGE}.retry`) }}
          </md-filled-tonal-button>
        </div>

        <div v-else-if="!withdrawals.loaded.value" data-testid="merchant-finance-withdrawals-skeleton" class="space-y-3" aria-hidden="true">
          <div v-for="placeholder in 3" :key="placeholder" class="ef-shimmer h-24 rounded-[var(--md-sys-shape-large)]" />
        </div>

        <EmptyState
          v-else-if="!withdrawals.items.value.length"
          data-testid="merchant-finance-withdrawals-empty"
          :message="t(`${PAGE}.withdrawals.empty`)"
        />

        <template v-else>
          <MerchantWithdrawalRecord
            v-for="withdrawal in withdrawals.items.value"
            :key="withdrawal.id"
            :withdrawal="withdrawal"
            :cancel-disabled="cancelBusy"
            @cancel="cancelling = $event"
          />

          <PaginationBar
            v-if="withdrawals.totalPages.value > 1"
            data-testid="merchant-finance-withdrawals-pagination"
            :current="withdrawals.page.value"
            :total-pages="withdrawals.totalPages.value"
            :total-elements="withdrawals.totalElements.value"
            :disabled="withdrawals.pending.value"
            @change="withdrawals.load"
          />
        </template>
      </div>

      <div v-else data-testid="merchant-finance-settlements" class="space-y-3">
        <div
          v-if="settlements.failed.value"
          role="alert"
          data-testid="merchant-finance-settlements-failed"
          class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] p-4 text-sm"
        >
          <span class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.records.loadFailed`) }}</span>
          <md-filled-tonal-button
            data-testid="merchant-finance-settlements-retry"
            :disabled="settlements.pending.value || undefined"
            @click="settlements.load(1)"
          >
            {{ t(`${PAGE}.retry`) }}
          </md-filled-tonal-button>
        </div>

        <div v-else-if="!settlements.loaded.value" data-testid="merchant-finance-settlements-skeleton" class="space-y-3" aria-hidden="true">
          <div v-for="placeholder in 3" :key="placeholder" class="ef-shimmer h-16 rounded-[var(--md-sys-shape-large)]" />
        </div>

        <EmptyState
          v-else-if="!settlements.items.value.length"
          data-testid="merchant-finance-settlements-empty"
          :message="t(`${PAGE}.settlements.empty`)"
        />

        <template v-else>
          <ul class="divide-y divide-[var(--md-sys-color-outline-variant)] rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] px-4">
            <MerchantSettlementRecord
              v-for="settlement in settlements.items.value"
              :key="settlement.id"
              :settlement="settlement"
            />
          </ul>

          <PaginationBar
            v-if="settlements.totalPages.value > 1"
            data-testid="merchant-finance-settlements-pagination"
            :current="settlements.page.value"
            :total-pages="settlements.totalPages.value"
            :total-elements="settlements.totalElements.value"
            :disabled="settlements.pending.value"
            @change="settlements.load"
          />
        </template>
      </div>
    </section>

    <MerchantPayoutAccountForm
      :open="accountFormOpen"
      :account="account"
      @close="accountFormOpen = false"
      @saved="onAccountSaved"
    />

    <MerchantWithdrawalDialog
      v-if="account && funds && policy"
      :open="withdrawalOpen"
      :account="account"
      :funds="funds"
      :policy="policy"
      @close="withdrawalOpen = false"
      @submitted="onWithdrawalSubmitted"
      @stale="onWithdrawalStale"
    />

    <ModalDialog
      :open="cancelling !== null"
      :title="t(`${PAGE}.withdrawals.cancel.title`)"
      data-testid="merchant-finance-cancel-dialog"
      @close="cancelling = null"
    >
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t(`${PAGE}.withdrawals.cancel.hint`, { amount: moneyLabel(cancelling?.amount ?? null, t) }) }}
      </p>
      <template #actions>
        <md-text-button @click="cancelling = null">{{ t('common.cancel') }}</md-text-button>
        <md-filled-button data-testid="merchant-finance-cancel-confirm" :disabled="cancelBusy || undefined" @click="confirmCancel">
          {{ t(`${PAGE}.withdrawals.cancel.confirm`) }}
        </md-filled-button>
      </template>
    </ModalDialog>
  </section>
</template>
