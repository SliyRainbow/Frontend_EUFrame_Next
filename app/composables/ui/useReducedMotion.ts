import { onBeforeUnmount, onMounted, readonly, ref } from 'vue'

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

/** SSR-safe one-shot check for the user's reduced-motion preference. */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && Boolean(window.matchMedia(REDUCED_MOTION_QUERY)?.matches)
}

/** Shared, reactive motion preference. Each caller releases its media listener on unmount. */
export function useReducedMotion() {
  const reduced = ref(false)
  let query: MediaQueryList | undefined
  const sync = () => { reduced.value = Boolean(query?.matches) }

  onMounted(() => {
    query = window.matchMedia?.(REDUCED_MOTION_QUERY)
    query?.addEventListener('change', sync)
    sync()
  })
  onBeforeUnmount(() => query?.removeEventListener('change', sync))

  return readonly(reduced)
}
