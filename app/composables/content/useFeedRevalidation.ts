import { onBeforeUnmount, onMounted, type MaybeRefOrGetter, toValue } from 'vue'
import type { ContentFeedHandle } from './useContentFeed'

export interface FeedRevalidationOptions {
  active?: MaybeRefOrGetter<boolean>
  freshnessMs?: number
  now?: () => number
}

const DEFAULT_FRESHNESS_MS = 60_000

export function useFeedRevalidation(feed: ContentFeedHandle, options: FeedRevalidationOptions = {}) {
  const now = options.now ?? Date.now
  const freshnessMs = options.freshnessMs ?? DEFAULT_FRESHNESS_MS
  let lastRefreshAt = 0

  async function revalidate(): Promise<void> {
    if (options.active !== undefined && !toValue(options.active)) return
    if (!feed.loaded.value || feed.refreshing.value) return
    const current = now()
    if (current - lastRefreshAt < freshnessMs) return
    lastRefreshAt = current
    await feed.softRefresh({ preservePagination: true })
  }

  function onVisibilityChange() {
    if (document.visibilityState === 'visible') void revalidate()
  }

  onMounted(() => {
    window.addEventListener('focus', revalidate)
    document.addEventListener('visibilitychange', onVisibilityChange)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('focus', revalidate)
    document.removeEventListener('visibilitychange', onVisibilityChange)
  })

  return { revalidate }
}
