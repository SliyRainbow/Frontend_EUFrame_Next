<script setup lang="ts">
import { computed } from 'vue'
import type {
  AriaBooleanState,
  AriaCurrentState,
  AriaHaspopupState,
  AriaPressedState
} from './IconButton.vue'
import UIcon from './UIcon.vue'

const props = withDefaults(defineProps<{
  variant?: 'filled' | 'tonal' | 'outlined' | 'text'
  icon?: string
  trailingIcon?: string
  iconClass?: string
  label?: string
  disabled?: boolean
  type?: 'button' | 'submit' | 'reset'
  ariaExpanded?: AriaBooleanState
  ariaPressed?: AriaPressedState
  ariaControls?: string
  ariaHaspopup?: AriaHaspopupState
  ariaCurrent?: AriaCurrentState
}>(), {
  variant: 'filled',
  icon: '',
  trailingIcon: '',
  iconClass: 'size-4 shrink-0',
  label: undefined,
  disabled: false,
  type: 'button',
  ariaExpanded: undefined,
  ariaPressed: undefined,
  ariaControls: undefined,
  ariaHaspopup: undefined,
  ariaCurrent: undefined
})

const emit = defineEmits<{ click: [event: MouseEvent] }>()

function normalizeAria<T extends string>(value: boolean | T | undefined): 'true' | 'false' | T | undefined {
  if (value === undefined) return undefined
  return typeof value === 'boolean' ? (value ? 'true' : 'false') : value
}

const resolvedAriaExpanded = computed(() => normalizeAria(props.ariaExpanded))
const resolvedAriaPressed = computed(() => normalizeAria(props.ariaPressed))
const resolvedAriaControls = computed(() => props.ariaControls || undefined)
const resolvedAriaHaspopup = computed(() => normalizeAria(props.ariaHaspopup))
const resolvedAriaCurrent = computed(() => normalizeAria(props.ariaCurrent))

function click(event: MouseEvent) {
  if (!props.disabled) emit('click', event)
}
</script>

<template>
  <button
    :type="type"
    :aria-label="label || undefined"
    :aria-expanded="resolvedAriaExpanded"
    :aria-pressed="resolvedAriaPressed"
    :aria-controls="resolvedAriaControls"
    :aria-haspopup="resolvedAriaHaspopup"
    :aria-current="resolvedAriaCurrent"
    :disabled="disabled"
    class="ui-action"
    :class="`ui-action--${variant}`"
    @click="click"
  >
    <slot name="icon">
      <UIcon v-if="icon" :name="icon" :class="iconClass" aria-hidden="true" />
    </slot>
    <slot />
    <slot name="trailing-icon">
      <UIcon v-if="trailingIcon" :name="trailingIcon" :class="iconClass" aria-hidden="true" />
    </slot>
    <md-ripple :disabled="disabled" />
  </button>
</template>
