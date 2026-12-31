<script setup lang="ts">
/**
 * 一张售后发起过的退款（新的在前）：退款单号、退回方式、退了多少、到了哪一步。
 *
 * <p>没退成（FAILED）与结果不明（UNKNOWN）只说一句「平台正在处理，钱不会丢」，不展示通道给的原因——
 * 那是支付通道的原话，买家与店主看了也做不了什么，平台在后台对着它核对。</p>
 */
import { useI18n } from '#imports'
import type { Refund, RefundStatus } from '../../features/commerce/model/afterSale'
import { formatAfterSaleTime, refundValueLabel } from '../../features/commerce/presentation/afterSale'

defineProps<{ refunds: Refund[] }>()

const { t, locale } = useI18n()

const STATUS_TONES: Record<RefundStatus, string> = {
  PROCESSING: 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]',
  SUCCEEDED: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  FAILED: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
  UNKNOWN: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
}

function valueOf(refund: Refund): string {
  return refundValueLabel({ amount: refund.amount, points: refund.points ?? 0 }, t)
}

function needsAttention(refund: Refund): boolean {
  return refund.status === 'FAILED' || refund.status === 'UNKNOWN'
}
</script>

<template>
  <ul data-testid="after-sale-refunds" class="divide-y divide-[var(--md-sys-color-outline-variant)]">
    <li
      v-for="refund in refunds"
      :key="refund.id"
      :data-testid="`after-sale-refund-${refund.id}`"
      class="space-y-1.5 py-3 text-sm first:pt-0 last:pb-0"
    >
      <div class="flex flex-wrap items-center gap-2">
        <span class="font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">{{ valueOf(refund) }}</span>
        <span
          :data-testid="`after-sale-refund-status-${refund.id}`"
          class="rounded-full px-2 py-0.5 text-xs font-semibold"
          :class="STATUS_TONES[refund.status]"
        >
          {{ t(`pages.afterSales.refunds.status.${refund.status.toLowerCase()}`) }}
        </span>
      </div>
      <dl class="grid gap-x-4 gap-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)] sm:grid-cols-2">
        <div class="flex min-w-0 gap-2">
          <dt class="shrink-0">
            {{ t('pages.afterSales.refunds.refundNo') }}
          </dt>
          <dd class="min-w-0 break-all font-mono">
            {{ refund.refundNo }}
          </dd>
        </div>
        <div class="flex gap-2">
          <dt>{{ t('pages.afterSales.refunds.method') }}</dt>
          <dd>{{ t(`pages.orders.paymentMethodValue.${refund.method.toLowerCase()}`) }}</dd>
        </div>
        <div class="flex gap-2">
          <dt>{{ t('pages.afterSales.refunds.createdAt') }}</dt>
          <dd><time :datetime="refund.createdAt">{{ formatAfterSaleTime(refund.createdAt, locale) }}</time></dd>
        </div>
        <div v-if="refund.finishedAt" class="flex gap-2">
          <dt>{{ t('pages.afterSales.refunds.finishedAt') }}</dt>
          <dd><time :datetime="refund.finishedAt">{{ formatAfterSaleTime(refund.finishedAt, locale) }}</time></dd>
        </div>
      </dl>
      <p
        v-if="needsAttention(refund)"
        :data-testid="`after-sale-refund-problem-${refund.id}`"
        class="text-xs text-amber-700 dark:text-amber-300"
      >
        {{ t('pages.afterSales.refunds.problem') }}
      </p>
    </li>
  </ul>
</template>
