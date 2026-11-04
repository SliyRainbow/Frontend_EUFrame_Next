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

  /**
   * 数据已经超过新鲜期才重取第一页。新鲜期从这份数据上次取回算起（SSR 首屏、首次加载、翻页、换一换都算），
   * 不只看上次重新验证——否则刚加载完的频道、刚水合的首屏会被紧接着再取一遍。
   * lastRefreshAt 另记一笔：重取失败时 updatedAt 不动，靠它避免每次聚焦都重试。
   */
  async function revalidate(): Promise<void> {
    if (options.active !== undefined && !toValue(options.active)) return
    if (!feed.loaded.value || feed.refreshing.value) return
    const current = now()
    if (current - Math.max(lastRefreshAt, feed.updatedAt.value) < freshnessMs) return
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
