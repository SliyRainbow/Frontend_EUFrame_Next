<script setup lang="ts">
/**
 * 订单金额的拆分：商品金额、满减、运费（或包邮）。合计由各页自己摆（买家页底栏、店主与平台页的合计栏），
 * 这里只说清合计是怎么来的——买家、店主、平台看到的是同一个写法。
 *
 * <p>付清了的单按实际付款方式写，没付的写能付的那几种（与合计同一口径）；满减只减现金。</p>
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { Order } from '../../features/commerce/model/order'
import { orderChargeLabels } from '../../features/commerce/presentation/order'

const props = defineProps<{ order: Order }>()

const { t } = useI18n()
const labels = computed(() => orderChargeLabels(props.order, t))
</script>

<template>
  <dl data-testid="order-amount-summary" class="space-y-1 text-sm">
    <div class="flex justify-between gap-4">
      <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.charges.goods') }}</dt>
      <dd class="tabular-nums text-[var(--md-sys-color-on-surface)]">{{ labels.goods }}</dd>
    </div>
    <div v-if="labels.discount" class="flex justify-between gap-4">
      <dt class="text-[var(--md-sys-color-on-surface-variant)]">
        {{ t(labels.discountCashOnly ? 'pages.orders.charges.discountCashOnly' : 'pages.orders.charges.discount') }}
      </dt>
      <dd data-testid="order-amount-discount" class="tabular-nums text-[var(--md-sys-color-error)]">−{{ labels.discount }}</dd>
    </div>
    <div class="flex justify-between gap-4">
      <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.charges.shipping') }}</dt>
      <dd data-testid="order-amount-shipping" class="tabular-nums text-[var(--md-sys-color-on-surface)]">
        {{ labels.shipping ?? t('pages.orders.charges.freeShipping') }}
      </dd>
    </div>
  </dl>
</template>
