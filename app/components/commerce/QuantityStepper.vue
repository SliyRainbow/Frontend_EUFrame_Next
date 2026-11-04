<script setup lang="ts">
/**
 * 购买数量步进器：商品页、购物车、确认订单弹窗共用一套样式与边界规则。
 *
 * <p>只管"在 [min, max] 里加一减一"，不管数量变了之后做什么——商品页改本地状态、
 * 购物车要调接口、弹窗要重算应付，都由调用方在 update:modelValue 里决定。</p>
 */
import { computed } from 'vue'
import { useI18n } from '#imports'

const props = withDefaults(defineProps<{
  modelValue: number
  min?: number
  /** 上限；null 表示不设。 */
  max?: number | null
  disabled?: boolean
  size?: 'sm' | 'md'
  /** 测试钩子：数字是 `${testId}`，两个按钮是 `${testId}-minus` / `${testId}-plus`。 */
  testId?: string
}>(), {
  min: 1,
  max: null,
  disabled: false,
  size: 'sm',
  testId: undefined
})

const emit = defineEmits<{ 'update:modelValue': [value: number] }>()

const { t } = useI18n()

const canDecrease = computed(() => !props.disabled && props.modelValue > props.min)
const canIncrease = computed(() => !props.disabled && (props.max === null || props.modelValue < props.max))

const buttonClass = computed(() => [
  'grid h-full place-items-center text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-surface-container)] disabled:opacity-40',
  props.size === 'md' ? 'w-9 text-lg' : 'w-8'
])

function step(delta: 1 | -1) {
  if (delta > 0 ? !canIncrease.value : !canDecrease.value) return
  emit('update:modelValue', props.modelValue + delta)
}
</script>

<template>
  <div
    class="inline-flex shrink-0 items-center rounded-full border border-[var(--md-sys-color-outline-variant)]"
    :class="size === 'md' ? 'h-9' : 'h-8'"
  >
    <button
      type="button"
      :data-testid="testId && `${testId}-minus`"
      :aria-label="t('common.quantityStepper.decrease')"
      :class="[buttonClass, 'rounded-l-full']"
      :disabled="!canDecrease || undefined"
      @click="step(-1)"
    >
      −
    </button>
    <span
      :data-testid="testId"
      class="text-center text-sm font-medium tabular-nums text-[var(--md-sys-color-on-surface)]"
      :class="size === 'md' ? 'w-10' : 'w-9'"
    >{{ modelValue }}</span>
    <button
      type="button"
      :data-testid="testId && `${testId}-plus`"
      :aria-label="t('common.quantityStepper.increase')"
      :class="[buttonClass, 'rounded-r-full']"
      :disabled="!canIncrease || undefined"
      @click="step(1)"
    >
      +
    </button>
  </div>
</template>
