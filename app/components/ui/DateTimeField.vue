<script setup lang="ts">
/**
 * 日期时间输入组件（本地时区、精确到分钟）。
 *
 * 采用与 Material Outlined Text Field 一致的 48px 描边圆角与顶边浮动标签样式，
 * 确保在促销满减、限时折扣等表单中与相邻输入框视觉高度及圆角完全统一。
 */
import { useId } from 'vue'

defineProps<{
  modelValue: string
  label: string
  testId?: string
  disabled?: boolean
  /** 选填时允许一键清空。 */
  optional?: boolean
}>()

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const id = useId()
</script>

<template>
  <div class="dt-field flex items-center gap-2 self-start">
    <div class="dt-field__box relative min-w-0 flex-1">
      <label :for="id" class="dt-field__label">{{ label }}</label>
      <input
        :id="id"
        type="datetime-local"
        :value="modelValue"
        :disabled="disabled"
        :data-testid="testId"
        class="dt-field__input"
        @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
      >
    </div>
    <md-icon-button
      v-if="optional && modelValue && !disabled"
      type="button"
      :data-testid="testId ? `${testId}-clear` : undefined"
      :aria-label="label"
      @click="emit('update:modelValue', '')"
    >
      <UIcon name="i-lucide-x" class="size-4" />
    </md-icon-button>
  </div>
</template>

<style scoped>
.dt-field__label {
  position: absolute;
  top: 0;
  left: 12px;
  z-index: 1;
  padding: 0 4px;
  border-radius: 2px;
  background: var(--dt-field-notch-bg, var(--md-sys-color-surface-container-lowest));
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.75rem;
  line-height: 1rem;
  transform: translateY(-50%);
  pointer-events: none;
  transition: color var(--ui-duration-fast) var(--md-motion-emphasized);
}

.dt-field__box:focus-within .dt-field__label {
  color: var(--md-sys-color-primary);
}

.dt-field__input {
  display: block;
  width: 100%;
  height: 48px;
  box-sizing: border-box;
  border: 1px solid var(--md-sys-color-outline);
  border-radius: var(--md-sys-shape-small);
  background-color: transparent;
  padding: 0 14px;
  color: var(--md-sys-color-on-surface);
  font: inherit;
  font-size: 0.9375rem;
  outline: none;
  transition: border-color var(--ui-duration-fast) var(--md-motion-emphasized), outline-color var(--ui-duration-fast) var(--md-motion-emphasized);
}

.dt-field__input:hover:not(:disabled) {
  border-color: var(--md-sys-color-on-surface);
}

.dt-field__input:focus {
  border-color: var(--md-sys-color-primary);
  outline: 1px solid var(--md-sys-color-primary);
  outline-offset: 0;
}

.dt-field__input:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
