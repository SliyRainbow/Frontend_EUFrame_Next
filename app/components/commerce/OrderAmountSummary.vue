<script setup lang="ts">
/**
 * 订单金额的拆分：商品金额、满减、运费（或包邮）。合计由各页自己摆（买家页底栏、店主与平台页的合计栏），
 * 这里只说清合计是怎么来的——买家、店主、平台看到的是同一个写法。
 *
 * <p>付清了的单按实际付款方式写，没付的写能付的那几种（与合计同一口径）；满减只减现金。</p>
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import OrderPrice from './OrderPrice.vue'
import type { Order } from '../../features/commerce/model/order'
import { orderChargePrices } from '../../features/commerce/presentation/order'

const props = defineProps<{ order: Order }>()

const { t } = useI18n()
const charges = computed(() => orderChargePrices(props.order))
</script>

<template>
  <dl data-testid="order-amount-summary" class="space-y-1 text-sm">
    <div class="flex items-baseline justify-between gap-4">
      <dt class="text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('pages.orders.charges.goods') }}
      </dt>
      <dd class="font-medium tabular-nums text-[var(--md-sys-color-on-surface)]">
        <OrderPrice v-bind="charges.goods" />
      </dd>
    </div>
    <div v-if="charges.discount" class="flex items-baseline justify-between gap-4">
      <dt class="text-[var(--md-sys-color-on-surface-variant)]">
        {{ t(charges.discountCashOnly ? 'pages.orders.charges.discountCashOnly' : 'pages.orders.charges.discount') }}
      </dt>
      <dd data-testid="order-amount-discount" class="font-medium tabular-nums text-[var(--md-sys-color-error)]">
        <OrderPrice v-bind="charges.discount" prefix="−" />
      </dd>
    </div>
    <div class="flex items-baseline justify-between gap-4">
      <dt class="text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('pages.orders.charges.shipping') }}
      </dt>
      <dd data-testid="order-amount-shipping" class="tabular-nums text-[var(--md-sys-color-on-surface)]">
        <OrderPrice v-if="charges.shipping" v-bind="charges.shipping" />
        <template v-else>
          {{ t('pages.orders.charges.freeShipping') }}
        </template>
      </dd>
    </div>
  </dl>
</template>
