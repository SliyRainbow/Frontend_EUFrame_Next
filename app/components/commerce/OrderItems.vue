<script setup lang="ts">
/**
 * 订单商品清单（参考淘宝/京东订单详情视觉层级）：
 *
 * 1. 单件包邮无优惠订单：商品行右侧仅展示数量 `× 1`，底部单行两端对齐展示「运费：包邮」与唯一加粗主色「实付款 / 应付款」；
 * 2. 含满减或运费差额的订单：不单独拉出左半边空白的价格底栏，交由外层详情面板与左侧「订单信息」双栏等高并排呈现。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import MerchantAvatar from './MerchantAvatar.vue'
import OrderLineThumbnail from './OrderLineThumbnail.vue'
import OrderPrice from './OrderPrice.vue'
import type { Order } from '../../features/commerce/model/order'
import {
  hasOrderChargeAdjustment,
  orderAmountLabelKey,
  orderTotalPrice
} from '../../features/commerce/presentation/order'

const props = withDefaults(defineProps<{
  order: Order
  embedded?: boolean
}>(), {
  embedded: false
})

const { t } = useI18n()

const totalQuantity = computed(() => props.order.lines.reduce((sum, line) => sum + line.quantity, 0))
const hasAdjustment = computed(() => hasOrderChargeAdjustment(props.order))
const showUnitPrice = computed(() => props.order.lines.length > 1 || totalQuantity.value > 1 || hasAdjustment.value)
</script>

<template>
  <section :class="embedded ? 'overflow-hidden' : 'ef-account-panel overflow-hidden'" aria-labelledby="order-items-heading">
    <header class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
      <h2 id="order-items-heading" class="flex min-w-0 items-center gap-2 text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
        <MerchantAvatar :src="order.merchantAvatarUrl" :name="order.merchantName" size="sm" />
        <span class="break-words">{{ order.merchantName ?? t('pages.market.card.unknownSeller') }}</span>
      </h2>
    </header>

    <ul class="divide-y divide-slate-100/80 px-5 dark:divide-slate-800/80">
      <li v-for="line in order.lines" :key="line.id" :data-testid="`order-line-${line.id}`" class="flex gap-3.5 py-3.5 sm:gap-4">
        <OrderLineThumbnail :src="line.imageUrl" :alt="line.productTitle" size="lg" fallback-icon="i-lucide-package" />
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0 flex-1">
              <h3 class="break-words text-sm font-semibold leading-6 text-[var(--md-sys-color-on-surface)]">
                {{ line.productTitle }}
              </h3>
              <p
                v-if="line.skuName"
                class="mt-1 inline-flex max-w-full items-center truncate rounded-md bg-[var(--ef-content-card-surface)] px-2 py-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]"
              >
                {{ t('pages.orders.lineSku') }}：{{ line.skuName }}
              </p>
            </div>
            <div class="shrink-0 text-right tabular-nums text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <OrderPrice
                v-if="showUnitPrice"
                :amount="line.unitPriceAmount"
                :points="line.unitPricePoints"
                class="font-medium text-[var(--md-sys-color-on-surface)]/80"
              />
              <p :class="showUnitPrice ? 'mt-0.5' : 'mt-1'">
                × {{ line.quantity }}
              </p>
            </div>
          </div>
          <slot name="line-actions" :line="line" />
        </div>
      </li>
    </ul>

    <!-- 包邮无满减订单：单行两端对齐收口，无左侧大块空白，也不重复罗列相等的商品金额 -->
    <footer
      v-if="!hasAdjustment"
      class="border-t border-slate-100/90 px-5 py-3 dark:border-slate-800"
    >
      <div class="flex flex-wrap items-baseline justify-between gap-3">
        <div class="flex flex-wrap items-center gap-x-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <span>{{ t('pages.orders.charges.shipping') }}：{{ t('pages.orders.charges.freeShipping') }}</span>
          <template v-if="totalQuantity > 1">
            <span aria-hidden="true">·</span>
            <span>{{ t('pages.orders.itemCount', { count: totalQuantity }) }}</span>
          </template>
        </div>

        <div class="ml-auto flex items-baseline gap-1.5">
          <span class="text-xs font-medium text-[var(--md-sys-color-on-surface)]">{{ t(orderAmountLabelKey(order)) }}</span>
          <strong data-testid="order-detail-total" class="text-lg font-bold tabular-nums text-[var(--md-sys-color-primary)] sm:text-xl">
            <OrderPrice v-bind="orderTotalPrice(order)" />
          </strong>
        </div>
      </div>

      <slot name="amount-note" />
    </footer>
  </section>
</template>
