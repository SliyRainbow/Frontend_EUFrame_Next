<script setup lang="ts">
import UIcon from './UIcon.vue'

const props = withDefaults(defineProps<{
  label: string
  icon?: string
  variant?: 'tonal' | 'standard' | 'filled' | 'overlay'
  size?: 'md' | 'compact'
  disabled?: boolean
  type?: 'button' | 'submit' | 'reset'
}>(), { icon: '', variant: 'tonal', size: 'md', disabled: false, type: 'button' })
const emit = defineEmits<{ click: [event: MouseEvent] }>()

function click(event: MouseEvent) {
  if (!props.disabled) emit('click', event)
}
</script>

<template>
  <button
    :type="type"
    :aria-label="label"
    :disabled="disabled"
    class="ui-icon-button"
    :class="[`ui-icon-button--${variant}`, size === 'compact' && 'ui-icon-button--compact']"
    @click="click"
  >
    <slot><UIcon v-if="icon" :name="icon" :class="size === 'compact' ? 'size-3.5' : 'size-5'" aria-hidden="true" /></slot>
    <md-ripple v-if="!(size === 'compact' && variant === 'overlay')" :disabled="disabled" />
  </button>
</template>
