import { useMediaQuery } from './useMediaQuery'

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

/** SSR-safe one-shot check for the user's reduced-motion preference. */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && Boolean(window.matchMedia(REDUCED_MOTION_QUERY)?.matches)
}

/** Shared, reactive motion preference. Each caller releases its media listener on unmount. */
export function useReducedMotion() {
  return useMediaQuery(REDUCED_MOTION_QUERY)
}
