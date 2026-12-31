<script setup lang="ts">
import { useI18n } from '#imports'
import UIcon from './UIcon.vue'

const props = withDefaults(defineProps<{
  modelValue: string
  placeholder?: string
  disabled?: boolean
  testId?: string
  ariaLabel?: string
  maxlength?: number
}>(), { placeholder: '', disabled: false, testId: 'search-field', ariaLabel: '', maxlength: undefined })
const emit = defineEmits<{ 'update:modelValue': [value: string], 'search': [value: string] }>()
const { t } = useI18n()

function clamp(value: string): string {
  return props.maxlength && props.maxlength > 0 ? value.slice(0, props.maxlength) : value
}

function input(event: Event) {
  if (props.disabled) return
  const target = event.target as EventTarget & { value?: string }
  const raw = target.value ?? ''
  const clamped = clamp(raw)
  if (clamped !== raw) target.value = clamped
  emit('update:modelValue', clamped)
}
function search(event: KeyboardEvent) {
  if (!props.disabled && !event.isComposing) emit('search', clamp(props.modelValue))
}
function clear() {
  if (props.disabled) return
  emit('update:modelValue', '')
  emit('search', '')
}
</script>

<!-- Material Web uses native named slots. -->
<template>
  <md-filled-text-field class="md-search-field ui-search-field" :data-testid="testId" :placeholder="placeholder" :aria-label="ariaLabel || placeholder || t('common.search')" :value="modelValue" :disabled="disabled" @input="input" @keydown.enter="search">
    <UIcon slot="leading-icon" name="i-lucide-search" />
    <md-icon-button v-if="modelValue" slot="trailing-icon" type="button" :data-testid="`${testId}-clear`" :aria-label="t('common.clearSearch')" :disabled="disabled || undefined" @click="clear">
      <UIcon name="i-lucide-x" class="size-4" />
    </md-icon-button>
  </md-filled-text-field>
</template>

<style scoped>
/* 显式前置声明全局级联层顺序：防止组件样式块在 SSR/首屏早于 main.css 注入时将 components 层锁定在 base 之前。 */
@layer theme, base, components, utilities;
@layer components {
  .ui-search-field { width: 100%; min-width: 0; max-width: 20rem; }
  .ui-search-field md-icon-button {
    --md-icon-button-state-layer-height: 32px;
    --md-icon-button-state-layer-width: 32px;
  }
  @media (max-width: 700px) { .ui-search-field { max-width: none; } }
}
</style>
