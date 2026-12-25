<script setup lang="ts">
/**
 * 订单与账单专用图标化金额组件。
 *
 * 与商城商品卡 `ProductPrice` 保持一致的货币视觉语言：现金采用缩小前缀 `¥` + 两位小数金额，
 * 积分采用金币图标 `i-lucide-coins` + 等宽数字，消除冗长的粗体汉字「积分」后缀。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import UIcon from '../ui/UIcon.vue'
import { formatMoneyAmount } from '../../utils/amount'

const props = withDefaults(defineProps<{
  amount?: string | null
  points?: number | null
  /** 历史混合单同时包含现金与积分部分时使用 `+` 连接；默认双标价订单使用「或」分隔。 */
  combined?: boolean
  prefix?: string
  fallback?: string
}>(), {
  amount: null,
  points: null,
  combined: false,
  prefix: '',
  fallback: '—'
})

const { t } = useI18n()
const formattedAmount = computed(() => (props.amount === null ? null : formatMoneyAmount(props.amount)))
const hasValue = computed(() => formattedAmount.value !== null || props.points !== null)
</script>

<template>
  <span class="order-price">
    <template v-if="hasValue">
      <span v-if="prefix" class="order-price__prefix">{{ prefix }}</span>
      <span v-if="formattedAmount !== null" class="order-price__option">
        <span class="order-price__symbol" data-price-currency="money">¥</span>
        <span data-price-amount="money">{{ formattedAmount }}</span>
      </span>
      <span v-if="formattedAmount !== null && points !== null" class="order-price__separator">
        {{ combined ? ' + ' : t('pages.market.card.priceSeparator') }}
      </span>
      <span
        v-if="points !== null"
        class="order-price__option"
        :title="t('pages.market.card.points', { points })"
      >
        <UIcon name="i-lucide-coins" class="order-price__points" data-price-currency="points" aria-hidden="true" />
        <span data-price-amount="points">{{ points }}</span>
      </span>
    </template>
    <span v-else>{{ fallback }}</span>
  </span>
</template>

<style scoped>
.order-price {
  display: inline-flex;
  max-width: 100%;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.15em 0.3em;
  font-variant-numeric: tabular-nums;
}

.order-price__prefix {
  margin-right: 0.05em;
}

.order-price__option {
  display: inline-flex;
  min-width: 0;
  max-width: 100%;
  align-items: baseline;
  gap: 0.16em;
}

.order-price__symbol {
  flex: none;
  font-size: max(0.75rem, 0.72em);
  font-weight: 600;
}

.order-price__points {
  align-self: center;
  flex: none;
  width: max(0.85rem, 0.82em);
  height: max(0.85rem, 0.82em);
}

.order-price__separator {
  font-size: max(0.75rem, 0.68em);
  font-weight: 400;
  color: var(--md-sys-color-on-surface-variant);
}
</style>
