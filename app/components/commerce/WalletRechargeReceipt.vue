<script setup lang="ts">
import { useI18n } from '#imports'
import type { WalletRecharge } from '../../features/commerce/api/walletRecharge'
import { formatOrderTime } from '../../features/commerce/presentation/order'
import { formatMoneyAmount } from '../../utils/amount'

defineProps<{ recharge: WalletRecharge, refreshing: boolean, refreshFailed: boolean }>()
defineEmits<{ dismiss: [], refresh: [], viewHistory: [] }>()
const { t, locale } = useI18n()
</script>

<template>
  <section data-testid="account-wallet-recharge-success" role="status" aria-live="polite" class="relative overflow-hidden rounded-2xl bg-[var(--md-sys-color-surface-container-low)] p-5 sm:p-6">
    <md-icon-button class="absolute right-2 top-2" :aria-label="t('common.close')" data-testid="recharge-receipt-dismiss" @click="$emit('dismiss')">
      <UIcon name="i-lucide-x" class="size-4" />
    </md-icon-button>
    <div class="flex gap-4 pr-6">
      <div class="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--md-custom-color-success-container)] text-[var(--md-custom-color-on-success-container)]" aria-hidden="true">
        <UIcon name="i-lucide-check" class="size-6" />
      </div>
      <div class="min-w-0 flex-1">
        <h2 class="text-base font-bold text-[var(--md-sys-color-on-surface)]">
          {{ t('account.wallet.recharge.received') }}
        </h2>
        <p class="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('account.wallet.recharge.receiptHint') }}
        </p>
        <p data-testid="recharge-receipt-amount" class="mt-4 text-3xl font-bold tracking-tight tabular-nums text-[var(--md-sys-color-primary)]">
          + ¥{{ formatMoneyAmount(recharge.amount) }}
        </p>
        <p v-if="recharge.paidAt" class="mt-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('account.wallet.recharge.receivedAt') }} <time :datetime="recharge.paidAt">{{ formatOrderTime(recharge.paidAt, locale) }}</time>
        </p>
        <p v-if="refreshFailed" data-testid="recharge-receipt-refresh-error" class="mt-3 text-sm text-[var(--md-sys-color-error)]">
          {{ t('account.wallet.recharge.balanceRefreshFailed') }}
        </p>
        <div class="mt-4 flex flex-wrap items-center gap-2">
          <md-filled-tonal-button v-if="refreshFailed" :disabled="refreshing || undefined" data-testid="recharge-receipt-refresh" @click="$emit('refresh')">
            {{ t('account.wallet.recharge.refreshBalance') }}
          </md-filled-tonal-button>
          <md-text-button data-testid="recharge-receipt-history" @click="$emit('viewHistory')">
            {{ t('account.wallet.recharge.viewHistory') }}
          </md-text-button>
          <span v-if="refreshing" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('account.wallet.recharge.updatingBalance') }}</span>
        </div>
      </div>
    </div>
  </section>
</template>
