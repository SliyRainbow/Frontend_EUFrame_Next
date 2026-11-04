<script setup lang="ts">
/**
 * 商城后台的状态标签：订单、售后、退款、现金收款、店铺五种状态共用一套外观。
 *
 * <p>颜色只表达「要不要有人管」：琥珀色是等平台或别人处理的，红色是钱可能出了问题的（结果不明的退款），
 * 绿色是办完了的，灰色是终止或无事可做的。文案来自 `admin.commerce.<kind>Status`。</p>
 */
import { computed } from 'vue'
import { useI18n } from '#imports'

export type CommerceStatusKind = 'order' | 'afterSale' | 'refund' | 'payment' | 'merchant'

type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

const props = defineProps<{
  kind: CommerceStatusKind
  status: string
}>()

const { t } = useI18n()

const TONES: Record<CommerceStatusKind, Record<string, Tone>> = {
  order: {
    PENDING_PAYMENT: 'neutral',
    PAID: 'warning',
    SHIPPED: 'info',
    FULFILLED: 'success',
    CANCELLED: 'neutral',
    REFUNDED: 'neutral'
  },
  afterSale: {
    REQUESTED: 'info',
    REJECTED: 'info',
    ESCALATED: 'warning',
    AWAITING_RETURN: 'info',
    RETURN_SHIPPED: 'info',
    REFUNDING: 'warning',
    REFUNDED: 'success',
    WITHDRAWN: 'neutral',
    CLOSED: 'neutral'
  },
  refund: { PROCESSING: 'info', SUCCEEDED: 'success', FAILED: 'warning', UNKNOWN: 'danger' },
  payment: { CREATED: 'neutral', PAID: 'success', CLOSED: 'neutral', UNAPPLIED: 'warning', RETURNED: 'neutral' },
  merchant: { ACTIVE: 'success', SUSPENDED: 'warning', CLOSED: 'neutral' }
}

const CLASSES: Record<Tone, string> = {
  success: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  warning: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
  danger: 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]',
  info: 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300',
  neutral: 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]'
}

const tone = computed<Tone>(() => TONES[props.kind][props.status] ?? 'neutral')
const label = computed(() => {
  const key = `admin.commerce.${props.kind}Status.${props.status}`
  const text = t(key)
  // 后端新加了状态而文案还没跟上时，显示原值也比显示一串 key 好认
  return text === key ? props.status : text
})
</script>

<template>
  <span
    :class="['inline-flex shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold', CLASSES[tone]]"
    :data-status="status"
  >
    {{ label }}
  </span>
</template>
