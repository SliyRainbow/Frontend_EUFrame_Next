import { onBeforeUnmount, onMounted, readonly, ref, type Ref } from 'vue'

/** SSR-safe reactive wrapper around `window.matchMedia` with automatic listener cleanup. */
export function useMediaQuery(
  query: string,
  onChange?: (matches: boolean) => void
): Readonly<Ref<boolean>> {
  const matches = ref(false)
  let media: MediaQueryList | undefined

  const handleChange = () => {
    const next = Boolean(media?.matches)
    matches.value = next
    onChange?.(next)
  }

  onMounted(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    media = window.matchMedia(query)
    if (!media) return
    matches.value = Boolean(media.matches)
    media.addEventListener?.('change', handleChange)
  })

  onBeforeUnmount(() => {
    media?.removeEventListener?.('change', handleChange)
  })

  return readonly(matches)
}
