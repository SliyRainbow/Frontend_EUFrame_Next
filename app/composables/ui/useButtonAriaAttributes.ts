import { computed, type ComputedRef } from 'vue'
import {
  normalizeAriaAttribute,
  type AriaBooleanState,
  type AriaCurrentState,
  type AriaHaspopupState,
  type AriaPressedState
} from './ariaHelpers'

export interface ButtonAriaProps {
  ariaExpanded?: AriaBooleanState
  ariaPressed?: AriaPressedState
  ariaControls?: string
  ariaHaspopup?: AriaHaspopupState
  ariaCurrent?: AriaCurrentState
}

export interface ButtonAriaBindings {
  resolvedAriaExpanded: ComputedRef<'true' | 'false' | undefined>
  resolvedAriaPressed: ComputedRef<'true' | 'false' | 'mixed' | undefined>
  resolvedAriaControls: ComputedRef<string | undefined>
  resolvedAriaHaspopup: ComputedRef<'true' | 'false' | 'menu' | 'listbox' | 'tree' | 'grid' | 'dialog' | undefined>
  resolvedAriaCurrent: ComputedRef<'true' | 'false' | 'page' | 'step' | 'location' | 'date' | 'time' | undefined>
}

/**
 * Normalizes optional ARIA state props on native button primitives into reactive DOM attribute bindings.
 */
export function useButtonAriaAttributes(props: ButtonAriaProps): ButtonAriaBindings {
  const resolvedAriaExpanded = computed(() => normalizeAriaAttribute(props.ariaExpanded))
  const resolvedAriaPressed = computed(() => normalizeAriaAttribute(props.ariaPressed))
  const resolvedAriaControls = computed(() => props.ariaControls || undefined)
  const resolvedAriaHaspopup = computed(() => normalizeAriaAttribute(props.ariaHaspopup))
  const resolvedAriaCurrent = computed(() => normalizeAriaAttribute(props.ariaCurrent))

  return {
    resolvedAriaExpanded,
    resolvedAriaPressed,
    resolvedAriaControls,
    resolvedAriaHaspopup,
    resolvedAriaCurrent
  }
}
