<script setup lang="ts">
/**
 * 资金页结算记录里的一行：哪张单（链到订单详情）、怎么付的、成交额与抽成（运费不抽成，单独写出来）、
 * 何时结算、到手多少。积分付的单不抽成，只写到手的积分。
 */
import { useI18n } from '#imports'
import { compareAmounts } from '../../utils/amount'
import type { Settlement } from '../../features/commerce/model/settlement'
import { formatOrderTime } from '../../features/commerce/presentation/order'
import { commissionRateLabel, moneyLabel, pointsLabel } from '../../features/commerce/presentation/merchantFinance'

defineProps<{ settlement: Settlement }>()

const { t, locale } = useI18n()
const PAGE = 'merchant.finance'

/** 这张单收过运费（运费不抽成）。 */
function hasShipping(settlement: Settlement): boolean {
  return settlement.shippingAmount !== null && compareAmounts(settlement.shippingAmount, '0') === 1
}

/** 抽成那一格：「抽成 5% · ¥5.00」；比例缺了只写「抽成」。 */
function commissionLine(settlement: Settlement): string {
  return t(`${PAGE}.settlements.commission`, {
    rate: commissionRateLabel(settlement.commissionRate, t) ?? t(`${PAGE}.settlements.commissionLabel`),
    amount: moneyLabel(settlement.commissionAmount, t)
  })
}
</script>

<template>
  <li
    :data-testid="`merchant-settlement-${settlement.id}`"
    class="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-3"
  >
    <div class="min-w-0 space-y-1">
      <div class="flex flex-wrap items-center gap-2">
        <NuxtLink
          :to="`/merchant/orders?orderId=${encodeURIComponent(settlement.orderId)}`"
          :data-testid="`merchant-settlement-order-${settlement.id}`"
          class="break-all font-mono text-sm text-[var(--md-sys-color-primary)] hover:underline"
        >
          {{ settlement.orderNo ?? t(`${PAGE}.settlements.orderUnknown`) }}
        </NuxtLink>
        <span class="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2.5 py-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t(`merchant.orderDetail.paymentMethodValue.${settlement.paymentMethod.toLowerCase()}`) }}
        </span>
      </div>
      <!-- 积分付的单只有积分：不抽成，没有成交额与抽成可写 -->
      <p
        v-if="settlement.points === null"
        :data-testid="`merchant-settlement-breakdown-${settlement.id}`"
        class="flex flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]"
      >
        <span>{{ t(`${PAGE}.settlements.gross`, { amount: moneyLabel(settlement.grossAmount, t) }) }}</span>
        <!-- 运费不抽成，原样归店铺：说清楚抽成为什么不是成交额乘比例 -->
        <span v-if="hasShipping(settlement)" :data-testid="`merchant-settlement-shipping-${settlement.id}`">
          {{ t(`${PAGE}.settlements.shipping`, { amount: moneyLabel(settlement.shippingAmount, t) }) }}
        </span>
        <span>{{ commissionLine(settlement) }}</span>
      </p>
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
        <time :datetime="settlement.settledAt">{{ t(`${PAGE}.settlements.settledAt`, { time: formatOrderTime(settlement.settledAt, locale) }) }}</time>
      </p>
    </div>
    <div class="shrink-0 text-right">
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ t(`${PAGE}.settlements.net`) }}
      </p>
      <p :data-testid="`merchant-settlement-net-${settlement.id}`" class="text-base font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">
        {{ settlement.points !== null ? pointsLabel(settlement.points, t) : moneyLabel(settlement.netAmount, t) }}
      </p>
    </div>
  </li>
</template>
