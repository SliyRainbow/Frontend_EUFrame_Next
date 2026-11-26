<script setup lang="ts">
/**
 * 承运商与运单号；运单号链到物流查询页（新窗口打开）。订单的发货、售后的退货，买家、店主、平台都用这一个写法。
 *
 * <p>站外地址用普通 a 标签：NuxtLink 只管站内路由。</p>
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import { trackingQueryUrl } from '../../features/commerce/presentation/order'

const props = defineProps<{
  carrier: string | null
  trackingNo: string | null
}>()

const { t } = useI18n()
const url = computed(() => trackingQueryUrl(props.trackingNo))
</script>

<template>
  <!-- 承运商后面留一个真空格：复制出来是「顺丰速运 SF123」而不是连在一起 -->
  <span class="inline-flex flex-wrap items-baseline gap-x-1.5">
    <span v-if="carrier">{{ `${carrier} ` }}</span>
    <a
      v-if="url"
      :href="url"
      target="_blank"
      rel="noopener noreferrer"
      data-testid="tracking-link"
      :aria-label="t('pages.orders.shipment.trackQuery', { trackingNo })"
      class="inline-flex items-center gap-1 break-all rounded-md bg-[var(--md-sys-color-surface-container-high)] px-1.5 py-0.5 font-mono text-xs font-medium text-[var(--md-sys-color-on-surface)] no-underline transition-colors hover:bg-[var(--md-sys-color-secondary-container)] hover:text-[var(--md-sys-color-on-secondary-container)]"
    >{{ trackingNo }}<UIcon name="i-lucide-external-link" class="size-3 shrink-0 opacity-75" aria-hidden="true" /></a>
  </span>
</template>
