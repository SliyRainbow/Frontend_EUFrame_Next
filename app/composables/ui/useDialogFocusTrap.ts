import { nextTick, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'

/**
 * Material Web custom element hosts delegate focus into Shadow DOM and commonly
 * report `tabIndex === -1` without an explicit `tabindex` attribute.
 */
export const MATERIAL_FOCUSABLE_CONTROLS = [
  'md-icon-button', 'md-filled-icon-button', 'md-filled-tonal-icon-button', 'md-outlined-icon-button',
  'md-text-button', 'md-filled-button', 'md-filled-tonal-button', 'md-elevated-button', 'md-outlined-button',
  'md-filled-text-field', 'md-outlined-text-field', 'md-filled-select', 'md-outlined-select',
  'md-checkbox', 'md-radio', 'md-switch', 'md-slider', 'md-assist-chip', 'md-filter-chip'
].join(',')

const FOCUSABLE_SELECTOR = `a[href], button, input, select, textarea, summary, [tabindex], ${MATERIAL_FOCUSABLE_CONTROLS}`

export interface UseDialogFocusTrapOptions {
  /** Reactive open state for the dialog or drawer. */
  open: MaybeRefOrGetter<boolean>
  /** Focusable dialog container element (should have `tabindex="-1"`). */
  container: Ref<HTMLElement | null>
  /** Invoked when Escape is pressed while the dialog is open. */
  onClose: () => void
  /** Optional hook invoked immediately when the dialog opens. */
  onOpen?: () => void
  /**
   * Optional guard evaluated when closing to decide whether trigger focus
   * should be restored (e.g. skip restoring when closing to open another dialog).
   */
  shouldRestoreFocus?: () => boolean
}

function getFocusableControls(element: HTMLElement): HTMLElement[] {
  return [...element.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)]
    .filter(control => (
      (control.tabIndex >= 0 || (control.matches(MATERIAL_FOCUSABLE_CONTROLS) && !control.hasAttribute('tabindex')))
      && !control.hasAttribute('disabled')
      && !control.closest('[inert]')
      && control.getClientRects().length > 0
    ))
}

/**
 * Shared focus management for modal dialogs, side sheets, and navigation drawers:
 * - Moves initial focus inside the container on open without overriding autofocused controls.
 * - Traps Tab / Shift+Tab across native controls and Material Web Shadow DOM hosts.
 * - Dismisses on Escape.
 * - Restores focus to the triggering control on close only when focus was not intentionally moved elsewhere.
 */
export function useDialogFocusTrap(options: UseDialogFocusTrapOptions) {
  let returnFocusTo: HTMLElement | null = null

  function handleKeydown(event: KeyboardEvent) {
    if (!toValue(options.open)) return

    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      options.onClose()
      return
    }

    const element = options.container.value
    if (!element || event.key !== 'Tab') return

    const controls = getFocusableControls(element)
    const first = controls[0]
    const last = controls.at(-1)
    const active = document.activeElement

    if (!first || !last) {
      event.preventDefault()
      element.focus()
    } else if (event.shiftKey && (active === first || active === element)) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && (active === last || active === element)) {
      event.preventDefault()
      first.focus()
    }
  }

  watch(() => toValue(options.open), async (open) => {
    if (typeof document === 'undefined') return

    if (open) {
      options.onOpen?.()
      const active = document.activeElement
      returnFocusTo = active instanceof HTMLElement && active !== document.body ? active : null
      await nextTick()
      if (!toValue(options.open)) return
      const element = options.container.value
      if (element && !element.contains(document.activeElement)) {
        element.focus({ preventScroll: true })
      }
      return
    }

    const target = returnFocusTo
    returnFocusTo = null
    if (options.shouldRestoreFocus && !options.shouldRestoreFocus()) return

    const active = document.activeElement
    const lost = !active || active === document.body || (options.container.value?.contains(active) ?? false)
    if (target?.isConnected && lost) {
      target.focus({ preventScroll: true })
    }
  }, { immediate: true })

  return {
    handleKeydown
  }
}
