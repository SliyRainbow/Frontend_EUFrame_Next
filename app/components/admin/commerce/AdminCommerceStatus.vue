<script setup lang="ts">
/**
 * 商城后台的状态标签：订单、售后、退款、现金收款、店铺五种状态共用一套外观。
 *
 * <p>颜色只表达「要不要有人管」：琥珀色是等平台或别人处理的，红色是钱可能出了问题的（结果不明的退款），
 * 绿色是办完了的，灰色是终止或无事可做的。文案来自 `admin.commerce.<kind>Status`。</p>
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import AdminStatusBadge, { type AdminStatusTone } from '../AdminStatusBadge.vue'

export type CommerceStatusKind = 'order' | 'afterSale' | 'refund' | 'payment' | 'merchant'

type Tone = Extract<AdminStatusTone, 'success' | 'warning' | 'danger' | 'info' | 'neutral'>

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

const tone = computed<Tone>(() => TONES[props.kind][props.status] ?? 'neutral')
const label = computed(() => {
  const key = `admin.commerce.${props.kind}Status.${props.status}`
  const text = t(key)
  // 后端新加了状态而文案还没跟上时，显示原值也比显示一串 key 好认
  return text === key ? props.status : text
})
</script>

<template>
  <AdminStatusBadge :tone="tone" :label="label" :data-status="status" />
</template>
