<script setup lang="ts">
/**
 * 账户中心左栏：钱包小卡（兼作「我的资产」主导航入口 + 余额/积分快捷直达）。
 * 不带硬编码路由依赖，点击通过 emit 抛给父组件统一跳转。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { UserProfileVO } from '../../features/user/api/profile'
import type { WalletTransactionType } from '../../features/user/api/wallet'

const props = withDefaults(defineProps<{
  profile: UserProfileVO | null
  active?: boolean
}>(), {
  active: false
})

const emit = defineEmits<{
  open: [tab: WalletTransactionType]
  navigate: []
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
    class="ef-account-panel p-4"
  >
    <button
      type="button"
      data-testid="account-wallet-entry"
      :aria-current="active ? 'page' : undefined"
      :class="[
        '-mx-1.5 mb-2.5 flex w-[calc(100%+0.75rem)] items-center justify-between rounded-xl px-2.5 py-1.5 text-sm font-bold transition',
        active
          ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
          : 'text-[var(--md-sys-color-on-surface)] hover:bg-[var(--ef-content-card-surface)]'
      ]"
      @click="emit('navigate')"
    >
      <span class="flex items-center gap-2">
        <UIcon name="i-lucide-wallet" class="size-4 shrink-0" />
        <span>{{ t('account.menu.wallet') }}</span>
      </span>
      <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0 opacity-60" />
    </button>

    <div class="grid grid-cols-2 gap-2.5">
      <button
        type="button"
        data-testid="account-wallet-balance"
        class="ef-account-subcard flex flex-col items-start px-3 py-2.5 text-left transition hover:bg-[var(--md-sys-color-surface-container-high)]"
        @click="emit('open', 'BALANCE')"
      >
        <div class="flex w-full items-center justify-between text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <span>{{ t('account.wallet.summary.balance') }}</span>
          <UIcon name="i-lucide-chevron-right" class="size-3 opacity-60" />
        </div>
        <div class="mt-1 font-mono text-base font-black tabular-nums text-[var(--md-sys-color-on-surface)]">
          ¥{{ balanceDisplay }}
        </div>
      </button>
      <button
        type="button"
        data-testid="account-wallet-points"
        class="ef-account-subcard flex flex-col items-start px-3 py-2.5 text-left transition hover:bg-[var(--md-sys-color-surface-container-high)]"
        @click="emit('open', 'POINTS')"
      >
        <div class="flex w-full items-center justify-between text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <span>{{ t('account.wallet.summary.points') }}</span>
          <UIcon name="i-lucide-chevron-right" class="size-3 opacity-60" />
        </div>
        <div class="mt-1 font-mono text-base font-black tabular-nums text-[var(--md-sys-color-on-surface)]">
          {{ pointsDisplay }}
        </div>
      </button>
    </div>
  </article>
</template>
