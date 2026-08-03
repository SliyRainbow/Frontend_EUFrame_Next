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
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRuntimeConfig  } from '#imports'
import PaginationBar from '../../components/shared/PaginationBar.vue'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'
import { useSeo } from '../../composables/ui/useSeo'
import { fetchWalletHistory, type WalletTransactionType, type WalletTransactionVO } from '../../services/user/wallet'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import type { SpringPage } from '../../services/http'

definePageMeta({
  middleware: 'auth'
})

const { t } = useI18n()
const { profile } = useCurrentUserProfile()
const { isAuthenticated } = useAuthSession()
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
  if (!isAuthenticated.value) return
  const ref$ = tab === 'BALANCE' ? balanceState : pointsState
  ref$.value = { ...ref$.value, current: page, pending: true }
  try {
    const result = await fetchWalletHistory(
      { page, size: PAGE_SIZE, type: tab },
      { apiBase }
    )
    ref$.value = { page: result, current: page, pending: false }
  } catch {
    ref$.value = { ...ref$.value, pending: false }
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
})

// 钱包小卡里点击充值/购买的占位（功能未上线，先告知"即将开放"）
const toastMessage = ref<string | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | null = null
function showComingSoon() {
  toastMessage.value = t('account.wallet.comingSoon')
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toastMessage.value = null }, 2400)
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
    <!-- 顶部两张操作卡 -->
    <div class="grid gap-4 sm:grid-cols-2">
      <!-- 余额卡 -->
      <article class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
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
              class="inline-flex h-8 items-center rounded-full bg-blue-600 px-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-500 dark:bg-blue-300 dark:text-[var(--md-sys-color-on-primary)] dark:hover:bg-blue-200 dark:hover:text-[var(--md-sys-color-on-primary-container)]"
              @click="showComingSoon"
            >
              {{ t('account.wallet.actions.recharge') }}
            </button>
          </div>
        </div>
      </article>

      <!-- 积分卡 -->
      <article class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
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
    <section class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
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
      class="pointer-events-none fixed inset-x-0 bottom-8 z-50 mx-auto w-fit rounded-md bg-slate-900 px-4 py-2 text-sm text-white shadow-lg dark:bg-slate-100 dark:text-slate-900"
    >
      {{ toastMessage }}
    </div>
  </section>
</template>
