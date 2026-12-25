/** Keep explicit Vue transition lifetimes aligned with the shared CSS tokens. */
export const UI_TRANSITION_MS = {
  dialog: { enter: 320, leave: 160 },
  popover: { enter: 200, leave: 140 },
  expand: { enter: 220, leave: 150 },
  pane: { enter: 200, leave: 130 },
  reduced: { enter: 120, leave: 120 }
} as const

/** Parses a CSS duration while preserving seconds values emitted by production minification. */
export function parseCssDurationMs(value: string, fallback: number): number {
  const match = /^(\d+(?:\.\d+)?|\.\d+)(ms|s)$/i.exec(value.trim())
  if (!match) return fallback
  const duration = Number(match[1]) * (match[2]!.toLowerCase() === 's' ? 1000 : 1)
  return Number.isFinite(duration) ? duration : fallback
}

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
