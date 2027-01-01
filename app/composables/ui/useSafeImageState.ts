import { computed, readonly, ref, toValue, watch } from 'vue'
import type { ComputedRef, MaybeRefOrGetter, Ref } from 'vue'
import { safeImageUrl } from '../../utils/safeUrl'

export interface SafeImageState {
  url: ComputedRef<string>
  failed: Readonly<Ref<boolean>>
  hasImage: ComputedRef<boolean>
  onError: () => void
}

/**
 * Sanitizes an image URL and tracks load-failure fallback state,
 * automatically resetting failure state whenever the resolved URL changes.
 */
export function useSafeImageState(source: MaybeRefOrGetter<string | null | undefined>): SafeImageState {
  const url = computed(() => safeImageUrl(toValue(source)))
  const failed = ref(false)

  watch(url, () => {
    failed.value = false
  })

  const hasImage = computed(() => Boolean(url.value) && !failed.value)
  const onError = () => {
    failed.value = true
  }

  return {
    url,
    failed: readonly(failed),
    hasImage,
    onError
  }
}
