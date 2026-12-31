<script setup lang="ts">
/**
 * 结算弹窗里一张单的金额拆分：商品金额、满减、运费（或包邮）与小计，外加「再买多少包邮」。
 *
 * <p>数字全部来自后端报价（与下单同一段定价），按这张单实际结算的货币写——用现金付的写元，用积分付的写积分；
 * 满减只减现金，积分单不出现那一行。</p>
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import { isZeroAmount } from '../../../utils/amount'
import { useMoneyFormatter } from '../../../composables/commerce/useMoneyFormatter'
import { freeShippingGap, type OrderQuote, type SettlementCurrency } from '../../../features/commerce/model/checkout'

const props = defineProps<{
  quote: OrderQuote
  currency: SettlementCurrency
  /** 报价对不上眼下的数量（新报价还在路上）：数字先淡下去，不让人当真。 */
  stale: boolean
}>()

const { t } = useI18n()

const money = useMoneyFormatter('pages.market.card.money')

function points(value: number): string {
  return t('pages.market.card.points', { points: value })
}

const inCash = computed(() => props.currency === 'cash')
const goods = computed(() => (inCash.value ? money(props.quote.goodsAmount) : points(props.quote.goodsPoints)))
const discount = computed(() =>
  (inCash.value && !isZeroAmount(props.quote.discountAmount) ? money(props.quote.discountAmount) : null))
/** 这张单按所付货币收的运费；包邮为 null。 */
const shipping = computed(() => {
  if (inCash.value) return isZeroAmount(props.quote.shippingAmount) ? null : money(props.quote.shippingAmount)
  return props.quote.shippingPoints > 0 ? points(props.quote.shippingPoints) : null
})
const subtotal = computed(() => (inCash.value ? money(props.quote.totalAmount) : points(props.quote.totalPoints)))
const gap = computed(() => {
  const value = freeShippingGap(props.quote, props.currency)
  if (value === null) return null
  return typeof value === 'number' ? points(value) : money(value)
})
</script>

<template>
  <dl
    :data-testid="`checkout-summary-${quote.merchantId}`"
    class="space-y-1 border-t border-[var(--md-sys-color-outline-variant)] px-4 py-3 text-xs text-[var(--md-sys-color-on-surface-variant)] transition-opacity"
    :class="{ 'opacity-50': stale }"
  >
    <div class="flex justify-between gap-3">
      <dt>{{ t('pages.checkout.summary.goods') }}</dt>
      <dd class="tabular-nums">
        {{ goods }}
      </dd>
    </div>
    <div v-if="discount" class="flex justify-between gap-3">
      <dt>{{ t('pages.checkout.summary.discount') }}</dt>
      <dd data-testid="checkout-summary-discount" class="tabular-nums text-[var(--md-sys-color-error)]">
        −{{ discount }}
      </dd>
    </div>
    <div class="flex justify-between gap-3">
      <dt>{{ t('pages.checkout.summary.shipping') }}</dt>
      <dd data-testid="checkout-summary-shipping" class="tabular-nums">
        {{ shipping ?? t('pages.checkout.summary.freeShipping') }}
      </dd>
    </div>
    <p v-if="gap" data-testid="checkout-summary-gap" class="text-[var(--md-sys-color-primary)]">
      {{ t('pages.checkout.summary.freeShippingGap', { amount: gap }) }}
    </p>
    <div class="flex justify-between gap-3 text-sm font-medium text-[var(--md-sys-color-on-surface)]">
      <dt>{{ t('pages.checkout.summary.subtotal') }}</dt>
      <dd data-testid="checkout-summary-subtotal" class="tabular-nums">
        {{ subtotal }}
      </dd>
    </div>
  </dl>
</template>
