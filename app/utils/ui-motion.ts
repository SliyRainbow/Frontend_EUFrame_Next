/** Keep explicit Vue transition lifetimes aligned with the shared CSS tokens. */
export const UI_TRANSITION_MS = {
  dialog: { enter: 320, leave: 160 },
  reduced: { enter: 120, leave: 120 }
} as const

/** Temporarily suspends native interaction while preserving an element's existing inert state. */
export function createTransitionInteraction() {
  const suspended = new WeakSet<Element>()
  function suspend(element: Element) {
    if (element.hasAttribute('inert')) return
    suspended.add(element)
    element.setAttribute('inert', '')
  }
  function restore(element: Element) {
    if (suspended.delete(element)) element.removeAttribute('inert')
  }
  return { suspend, restore }
}
