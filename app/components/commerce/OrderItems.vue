<script setup lang="ts">
/**
 * 订单的商品行清单：店铺抬头、逐行快照、金额拆分（商品、满减、运费）与合计。
 *
 * <p>每行末尾留一个 {@code line-actions} 插槽：评价这类"行级操作"由页面按订单状态决定放不放，
 * 清单本身只管展示快照，不认识任何操作。</p>
 */
import { useI18n } from '#imports'
import MerchantAvatar from './MerchantAvatar.vue'
import OrderAmountSummary from './OrderAmountSummary.vue'
import type { Order } from '../../features/commerce/model/order'
import { orderLineTotalLabel, orderTotalLabel, priceOptionsLabel } from '../../features/commerce/presentation/order'

defineProps<{ order: Order }>()
const { t } = useI18n()
</script>

<template>
  <section class="overflow-hidden rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)]" aria-labelledby="order-items-heading">
    <header class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--md-sys-color-outline-variant)] px-5 py-4">
      <h2 id="order-items-heading" class="flex min-w-0 items-center gap-2 text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
        <MerchantAvatar :src="order.merchantAvatarUrl" :name="order.merchantName" size="sm" />
        <span class="break-words">{{ order.merchantName ?? t('pages.market.card.unknownSeller') }}</span>
      </h2>
      <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('pages.orders.itemCount', { count: order.lines.reduce((sum, line) => sum + line.quantity, 0) }) }}
      </span>
    </header>
    <ul class="divide-y divide-[var(--md-sys-color-outline-variant)] px-5">
      <li v-for="line in order.lines" :key="line.id" :data-testid="`order-line-${line.id}`" class="flex gap-3 py-5 sm:gap-4">
        <!-- 订单未保存图片快照，不读取现商品图片冒充历史成交信息。 -->
        <div class="grid size-12 shrink-0 place-items-center rounded-xl bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] sm:size-14" aria-hidden="true">
          <UIcon name="i-lucide-package" class="size-6" />
        </div>
        <div class="min-w-0 flex-1">
          <h3 class="break-words text-sm font-semibold leading-6 text-[var(--md-sys-color-on-surface)]">{{ line.productTitle }}</h3>
          <p class="mt-1 break-words text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('pages.orders.lineSku') }}：{{ line.skuName }}
          </p>
          <div class="mt-3 flex flex-wrap items-end justify-between gap-x-5 gap-y-2">
            <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ priceOptionsLabel(line.unitPriceAmount, line.unitPricePoints, t) }} <span class="ml-2">× {{ line.quantity }}</span>
            </span>
            <div class="text-right text-sm font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">
              <span class="mr-2 text-xs font-normal text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.lineTotal') }}</span>
              {{ orderLineTotalLabel(line, t) }}
            </div>
          </div>
          <slot name="line-actions" :line="line" />
        </div>
      </li>
    </ul>
    <footer class="space-y-3 border-t border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-5 py-4">
      <OrderAmountSummary :order="order" class="ml-auto max-w-xs" />
      <div class="flex flex-wrap items-center justify-end gap-3">
        <span class="text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.orderAmount') }}</span>
        <strong data-testid="order-detail-total" class="text-xl font-bold tabular-nums text-[var(--md-sys-color-primary)]">{{ orderTotalLabel(order, t) }}</strong>
      </div>
    </footer>
  </section>
</template>
