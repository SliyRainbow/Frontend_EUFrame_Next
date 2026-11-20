import { onBeforeUnmount, readonly, ref } from 'vue'

type Control = HTMLAnchorElement | HTMLButtonElement
interface Options {
  accept?: (control: Control) => boolean
}

/** Activate short touch taps once, even when a carousel has just moved its
 *  contents. Native mouse/keyboard clicks and long-press menus stay native. */
export function useCarouselTap(options: Options = {}) {
  const interacting = ref(false)
  let press: { control: Control; id: number; x: number; y: number; started: number } | undefined
  let tapped: Control | undefined
  function disabled(control: Control) {
    return control.closest('[inert]') || control.getAttribute('aria-disabled') === 'true'
      || (control instanceof HTMLButtonElement && control.disabled)
  }
  function cancel() {
    press = undefined
    tapped = undefined
    interacting.value = false
  }
  function onPointerdownCapture(event: PointerEvent) {
    cancel()
    if (event.pointerType !== 'touch' || event.isPrimary === false) return
    const control = (event.target as Element).closest<Control>('a[href], button')
    if (!control || disabled(control) || options.accept?.(control) === false) return
    press = { control, id: event.pointerId, x: event.clientX, y: event.clientY, started: event.timeStamp }
    interacting.value = true
  }
  function onPointerupCapture(event: PointerEvent) {
    const previous = press
    press = undefined
    interacting.value = false
    if (previous && previous.id === event.pointerId && event.timeStamp - previous.started < 500
      && Math.abs(event.clientX - previous.x) < 12 && Math.abs(event.clientY - previous.y) < 12) tapped = previous.control
  }
  function onTouchendCapture(event: TouchEvent) {
    const control = tapped
    tapped = undefined
    if (!control?.isConnected || disabled(control) || !event.cancelable || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    control.click()
  }
  onBeforeUnmount(cancel)
  return {
    interacting: readonly(interacting), cancel,
    handlers: { onPointerdownCapture, onPointerupCapture, onTouchendCapture, onPointercancelCapture: cancel, onContextmenuCapture: cancel }
  }
}
