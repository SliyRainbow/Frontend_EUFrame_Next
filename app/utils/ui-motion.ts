/** Keep explicit Vue transition lifetimes aligned with the shared CSS tokens. */
export const UI_TRANSITION_MS = {
  dialog: { enter: 320, leave: 160 },
  reduced: { enter: 120, leave: 120 }
} as const
