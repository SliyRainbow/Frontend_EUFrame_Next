<script setup lang="ts">
/**
 * 资金页提现记录里的一笔：单号、状态、金额、打到哪个账户、各个时刻；打款了写流水号，驳回了写原因、说明钱已退回；
 * 还在排队的可以撤回（由页面二次确认），平台已经开始打款的说明为什么不能撤回。
 */
import { useI18n } from '#imports'
import { isWithdrawalPending, merchantCanCancelWithdrawal, type Withdrawal } from '../../features/commerce/model/settlement'
import { formatOrderTime } from '../../features/commerce/presentation/order'
import {
  maskedAccountLabel,
  moneyLabel,
  withdrawalMoments,
  withdrawalStatusLabel,
  withdrawalStatusTone
} from '../../features/commerce/presentation/merchant-finance'

defineProps<{
  withdrawal: Withdrawal
  /** 正在撤回别的那一笔：撤回按钮先置灰。 */
  cancelDisabled: boolean
}>()

const emit = defineEmits<{ cancel: [withdrawal: Withdrawal] }>()

const { t, locale } = useI18n()
const PAGE = 'merchant.finance'
</script>

<template>
  <article
    :data-testid="`merchant-withdrawal-${withdrawal.id}`"
    class="space-y-2 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-lowest)] p-4"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex min-w-0 flex-wrap items-center gap-2">
        <span class="break-all font-mono text-sm text-[var(--md-sys-color-on-surface)]">{{ withdrawal.withdrawalNo }}</span>
        <span
          :data-testid="`merchant-withdrawal-status-${withdrawal.id}`"
          class="rounded-full px-2.5 py-0.5 text-xs font-semibold"
          :class="withdrawalStatusTone(withdrawal.status)"
        >
          {{ withdrawalStatusLabel(withdrawal.status, t) }}
        </span>
      </div>
      <span class="text-base font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">{{ moneyLabel(withdrawal.amount, t) }}</span>
    </div>

    <p class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
      {{ t(`${PAGE}.withdrawals.to`, {
        account: maskedAccountLabel(withdrawal.payoutMethod, withdrawal.accountMask, withdrawal.bankName, t)
      }) }}
    </p>
    <p class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
      <time
        v-for="moment in withdrawalMoments(withdrawal)"
        :key="moment.key"
        :data-testid="`merchant-withdrawal-moment-${withdrawal.id}-${moment.key}`"
        :datetime="moment.at"
      >
        {{ t(moment.labelKey, { time: formatOrderTime(moment.at, locale) }) }}
      </time>
    </p>

    <p
      v-if="withdrawal.status === 'PAID' && withdrawal.paymentReference"
      :data-testid="`merchant-withdrawal-reference-${withdrawal.id}`"
      class="break-words text-sm text-[var(--md-sys-color-on-surface)]"
    >
      {{ t(`${PAGE}.withdrawals.reference`, { reference: withdrawal.paymentReference }) }}
    </p>
    <div
      v-if="withdrawal.status === 'REJECTED'"
      :data-testid="`merchant-withdrawal-rejected-${withdrawal.id}`"
      class="space-y-0.5 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-error-container)] px-3 py-2 text-sm text-[var(--md-sys-color-on-error-container)]"
    >
      <p v-if="withdrawal.rejectReason" class="whitespace-pre-line break-words">
        {{ t(`${PAGE}.withdrawals.rejectReason`, { reason: withdrawal.rejectReason }) }}
      </p>
      <p class="text-xs">{{ t(`${PAGE}.withdrawals.returned`) }}</p>
    </div>

    <div v-if="merchantCanCancelWithdrawal(withdrawal)" class="flex flex-wrap items-center justify-between gap-2">
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.withdrawals.queued`) }}</p>
      <md-text-button
        :data-testid="`merchant-withdrawal-cancel-${withdrawal.id}`"
        :disabled="cancelDisabled || undefined"
        @click="emit('cancel', withdrawal)"
      >
        {{ t(`${PAGE}.withdrawals.cancel.action`) }}
      </md-text-button>
    </div>
    <!-- 还没办结却不能撤回：平台已经开始打款 -->
    <p
      v-else-if="isWithdrawalPending(withdrawal.status)"
      :data-testid="`merchant-withdrawal-processing-note-${withdrawal.id}`"
      class="text-xs text-[var(--md-sys-color-on-surface-variant)]"
    >
      {{ t(`${PAGE}.withdrawals.processing`) }}
    </p>
  </article>
</template>
