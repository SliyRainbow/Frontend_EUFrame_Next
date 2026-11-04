<script setup lang="ts">
/**
 * 日期时间输入（本地时区、精确到分钟）。
 *
 * <p>Material Web 的文本框不支持 datetime-local（类型上列为 unsupported，标签会压住浏览器自带的占位），
 * 所以用原生输入框，配同一套描边、圆角与标签颜色。值是 `2026-10-20T16:00` 这样的本地钟点，
 * 与 ISO 时刻的互转见 utils/local-date-time。</p>
 */
import { useId } from 'vue'

defineProps<{
  modelValue: string
  label: string
  testId?: string
  disabled?: boolean
  /** 选填时可以清空（清空即不设）。 */
  optional?: boolean
}>()

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const id = useId()
</script>

<template>
  <div class="space-y-1">
    <label :for="id" class="block text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ label }}</label>
    <div class="flex items-center gap-2">
      <input
        :id="id"
        type="datetime-local"
        :value="modelValue"
        :disabled="disabled"
        :data-testid="testId"
        class="h-12 min-w-0 flex-1 rounded-[var(--md-sys-shape-extra-small)] border border-[var(--md-sys-color-outline)] bg-transparent px-3 text-sm text-[var(--md-sys-color-on-surface)] outline-none transition-colors focus:border-2 focus:border-[var(--md-sys-color-primary)] disabled:opacity-60"
        @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
      >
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
  </div>
</template>
