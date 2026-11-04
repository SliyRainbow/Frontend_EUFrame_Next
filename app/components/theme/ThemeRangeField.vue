<script setup lang="ts">
/** 一个有界数值：名称、当前值与滑块。拖动时实时改 v-model。 */
import { numberOf } from '../../utils/control-value'

defineProps<{
  label: string
  min: number
  max: number
  step: number
  /** 数值后面的单位，如 % 或 px */
  suffix?: string
  testId: string
}>()

const model = defineModel<number>({ required: true })

function onInput(event: Event) {
  const value = numberOf(event)
  if (Number.isFinite(value)) model.value = value
}
</script>

<template>
  <div class="space-y-1">
    <div class="flex items-center justify-between text-sm text-[var(--md-sys-color-on-surface)]">
      <span>{{ label }}</span>
      <span :data-testid="`${testId}-value`" class="tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ model }}{{ suffix }}</span>
    </div>
    <md-slider
      :data-testid="testId"
      class="w-full"
      :min="min"
      :max="max"
      :step="step"
      :value="model"
      :aria-label="label"
      @input="onInput"
    />
  </div>
</template>
