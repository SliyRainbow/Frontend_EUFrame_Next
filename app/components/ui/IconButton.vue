<script setup lang="ts">
import type {
  AriaBooleanState,
  AriaCurrentState,
  AriaHaspopupState,
  AriaPressedState
} from '../../composables/ui/ariaHelpers'
import { useButtonAriaAttributes } from '../../composables/ui/useButtonAriaAttributes'
import UIcon from './UIcon.vue'

export type {
  AriaBooleanState,
  AriaCurrentState,
  AriaHaspopupState,
  AriaPressedState
}

const props = withDefaults(defineProps<{
  label: string
  icon?: string
  variant?: 'tonal' | 'standard' | 'filled' | 'overlay'
  size?: 'md' | 'compact'
  disabled?: boolean
  type?: 'button' | 'submit' | 'reset'
  ariaExpanded?: AriaBooleanState
  ariaPressed?: AriaPressedState
  ariaControls?: string
  ariaHaspopup?: AriaHaspopupState
  ariaCurrent?: AriaCurrentState
}>(), {
  icon: '',
  variant: 'tonal',
  size: 'md',
  disabled: false,
  type: 'button',
  ariaExpanded: undefined,
  ariaPressed: undefined,
  ariaControls: undefined,
  ariaHaspopup: undefined,
  ariaCurrent: undefined
})
const emit = defineEmits<{ click: [event: MouseEvent] }>()

const {
  resolvedAriaExpanded,
  resolvedAriaPressed,
  resolvedAriaControls,
  resolvedAriaHaspopup,
  resolvedAriaCurrent
} = useButtonAriaAttributes(props)

function click(event: MouseEvent) {
  if (!props.disabled) emit('click', event)
}
</script>

<template>
  <button
    :type="type"
    :aria-label="label"
    :aria-expanded="resolvedAriaExpanded"
    :aria-pressed="resolvedAriaPressed"
    :aria-controls="resolvedAriaControls"
    :aria-haspopup="resolvedAriaHaspopup"
    :aria-current="resolvedAriaCurrent"
    :disabled="disabled"
    class="ui-icon-button"
    :class="[`ui-icon-button--${variant}`, size === 'compact' && 'ui-icon-button--compact']"
    @click="click"
  >
    <slot><UIcon v-if="icon" :name="icon" :class="size === 'compact' ? 'size-3.5' : 'size-5'" aria-hidden="true" /></slot>
    <md-ripple v-if="!(size === 'compact' && variant === 'overlay')" :disabled="disabled" />
  </button>
</template>
