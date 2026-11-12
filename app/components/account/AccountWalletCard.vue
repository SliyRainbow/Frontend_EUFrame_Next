<script setup lang="ts">
/**
 * 账户中心左栏：钱包小卡（余额 + 积分）。
 * 不带跳转能力，点击通过 emit 抛给父组件——避免组件硬依赖 router。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { UserProfileVO } from '../../features/user/api/profile'
import type { WalletTransactionType } from '../../features/user/api/wallet'

const props = defineProps<{
  profile: UserProfileVO | null
}>()

const emit = defineEmits<{
  open: [tab: WalletTransactionType]
}>()

const { t } = useI18n()

const balanceDisplay = computed(() => {
  const v = props.profile?.balance
  if (v == null) return '0'
  const num = typeof v === 'string' ? Number(v) : v
  if (!Number.isFinite(num)) return '0'
  return Number.isInteger(num) ? String(num) : num.toFixed(2)
})

const pointsDisplay = computed(() => props.profile?.points ?? 0)
</script>

<template>
  <article
    data-testid="account-wallet-card"
    class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
  >
    <h2 class="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">
      {{ t('account.wallet.summary.balance') }} / {{ t('account.wallet.summary.points') }}
    </h2>
    <div class="grid grid-cols-2 gap-2.5">
      <button
        type="button"
        data-testid="account-wallet-balance"
        class="flex flex-col items-start rounded-md bg-slate-50 px-3 py-2.5 text-left transition hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700"
        @click="emit('open', 'BALANCE')"
      >
        <div class="flex w-full items-center justify-between text-xs text-slate-400">
          <span>{{ t('account.wallet.summary.balance') }}</span>
          <UIcon name="i-lucide-chevron-right" class="size-3" />
        </div>
        <div class="mt-1 font-mono text-base font-black text-slate-900 dark:text-slate-100">¥{{ balanceDisplay }}</div>
      </button>
      <button
        type="button"
        data-testid="account-wallet-points"
        class="flex flex-col items-start rounded-md bg-slate-50 px-3 py-2.5 text-left transition hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700"
        @click="emit('open', 'POINTS')"
      >
        <div class="flex w-full items-center justify-between text-xs text-slate-400">
          <span>{{ t('account.wallet.summary.points') }}</span>
          <UIcon name="i-lucide-chevron-right" class="size-3" />
        </div>
        <div class="mt-1 font-mono text-base font-black text-slate-900 dark:text-slate-100">{{ pointsDisplay }}</div>
      </button>
    </div>
  </article>
</template>
