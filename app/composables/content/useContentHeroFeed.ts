import { watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import type { ContentType } from '../../features/content/api/content-taxonomy'
import type { ContentFeedType } from '../../features/content/model/content-feed'
import { useContentDiscovery } from './useContentDiscovery'
import { useContentFeed } from './useContentFeed'
import { useFeedRevalidation } from './useFeedRevalidation'
import { useAuthSession } from '../auth/useAuthSession'

/** Hero 独立于主流排序，仅在分区首页加载和刷新。 */
export function useContentHeroFeed(type: ContentType, size: number) {
  const { category } = useContentDiscovery(type)
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const feed = useContentFeed({
    type: type.toLowerCase() as ContentFeedType,
    sort: 'trending',
    size,
    apiBase,
    cacheKey: `${type.toLowerCase()}-hero`,
    immediate: !category.value
  })
  watch(category, value => { if (!value) void feed.ensureLoaded() })
  const { sessionKey } = useAuthSession()
  watch(sessionKey, () => { if (!category.value) void feed.loadInitial() }, { flush: 'post' })
  useFeedRevalidation(feed, { active: () => !category.value })
  return feed
}
