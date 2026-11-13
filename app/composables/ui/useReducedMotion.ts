import { onBeforeUnmount, onMounted, readonly, ref } from 'vue'

/** Shared, reactive motion preference. Each caller releases its media listener on unmount. */
export function useReducedMotion() {
  const reduced = ref(false)
  let query: MediaQueryList | undefined
  const sync = () => { reduced.value = Boolean(query?.matches) }

  onMounted(() => {
    query = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    query?.addEventListener('change', sync)
    sync()
  })
  onBeforeUnmount(() => query?.removeEventListener('change', sync))

  return readonly(reduced)
}
