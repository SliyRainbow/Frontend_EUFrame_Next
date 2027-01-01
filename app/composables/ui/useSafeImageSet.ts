import { reactive } from 'vue'
import { safeImageUrl } from '../../utils/safeUrl'

export interface SafeImageSet {
  resolve: (raw: string | null | undefined) => string
  has: (raw: string | null | undefined) => boolean
  markFailed: (source: string | null | undefined) => void
  clear: () => void
}

/**
 * Sanitizes image URLs and tracks load failures across a collection of images
 * (such as carousels, cover decks, and candidate pickers).
 */
export function useSafeImageSet(): SafeImageSet {
  const failed = reactive(new Set<string>())

  const resolve = (raw: string | null | undefined): string => {
    const url = safeImageUrl(raw)
    return url && !failed.has(url) ? url : ''
  }

  const has = (raw: string | null | undefined): boolean => Boolean(resolve(raw))

  const markFailed = (source: string | null | undefined): void => {
    const url = safeImageUrl(source)
    if (url) failed.add(url)
  }

  const clear = (): void => {
    if (failed.size > 0) failed.clear()
  }

  return {
    resolve,
    has,
    markFailed,
    clear
  }
}
