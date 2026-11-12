import { computed, reactive, watch, toValue, type MaybeRefOrGetter } from 'vue'
import { useRequestFetch, useRuntimeConfig } from '#imports'
import { useContentFeed, type ContentFeedHandle } from './useContentFeed'
import { useContentDiscovery } from './useContentDiscovery'
import { useFeedRevalidation } from './useFeedRevalidation'
import { useAuthSession } from '../auth/useAuthSession'
import { fetchRecommendations } from '../../features/recommendation/api/recommendations'
import type { ContentType } from '../../features/content/api/content-taxonomy'
import type { ContentFeedType, ContentFeedRequest } from '../../features/content/model/content-feed'
import type { Fetcher } from '../../services/http'

/** 分区推荐与普通排序使用独立缓存，只加载当前选中的信息流。 */
export function useContentDiscoveryFeed(type: ContentType, size: number, options: {
  recommendationSize?: number
  preloadRecommendations?: MaybeRefOrGetter<boolean>
} = {}) {
  const { category, sort } = useContentDiscovery(type)
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const requestFetch = import.meta.server ? useRequestFetch() as Fetcher : undefined
  const contentType = type.toLowerCase() as ContentFeedType
  const preloadRecommendations = () => toValue(options.preloadRecommendations) === true
  const scope = { type: contentType, size, apiBase, category: category.value || undefined }
  const recommendedOptions = reactive({
    ...scope,
    size: options.recommendationSize ?? size,
    sort: 'trending' as const,
    immediate: sort.value === 'recommended' || preloadRecommendations(),
    cacheKey: `${contentType}-discovery:recommended`,
    fetchFeed: (params: ContentFeedRequest, context?: { signal: AbortSignal }) => fetchRecommendations(
      { type: contentType, category: params.category, cursor: params.cursor, seed: params.seed, size: params.size },
      { apiBase, fetcher: requestFetch, signal: context?.signal }
    )
  })
  const orderedOptions = reactive({
    ...scope,
    sort: sort.value === 'trending' ? 'trending' as const : 'latest' as const,
    immediate: sort.value !== 'recommended',
    cacheKey: `${contentType}-discovery:ordered`
  })
  const recommended = useContentFeed(recommendedOptions)
  const ordered = useContentFeed(orderedOptions)
  const current = () => sort.value === 'recommended' ? recommended : ordered
  watch([category, sort], ([value, order]) => {
    recommendedOptions.category = value || undefined
    orderedOptions.category = value || undefined
    orderedOptions.sort = order === 'trending' ? 'trending' : 'latest'
    void current().ensureLoaded()
    if (preloadRecommendations() && current() !== recommended) void recommended.ensureLoaded()
  })
  watch(preloadRecommendations, enabled => {
    if (enabled && sort.value !== 'recommended') void recommended.ensureLoaded()
  })
  useFeedRevalidation(recommended, { active: () => sort.value === 'recommended' || preloadRecommendations() })
  useFeedRevalidation(ordered, { active: () => sort.value !== 'recommended' })
  const { sessionKey } = useAuthSession()
  watch(sessionKey, () => {
    void current().loadInitial()
    if (preloadRecommendations() && current() !== recommended) void recommended.loadInitial()
  }, { flush: 'post' })

  const result = {
    items: computed(() => current().items.value),
    pending: computed(() => current().pending.value),
    error: computed(() => current().error.value),
    nextCursor: computed(() => current().nextCursor.value),
    hasMore: computed(() => current().hasMore.value),
    loaded: computed(() => current().loaded.value),
    updatedAt: computed(() => current().updatedAt.value),
    personalized: computed(() => current().personalized.value),
    loadingMore: computed(() => current().loadingMore.value),
    refreshing: computed(() => current().refreshing.value),
    autoLoadExhausted: computed(() => current().autoLoadExhausted.value),
    isStale: computed(() => current().isStale.value),
    ensureLoaded: () => current().ensureLoaded(),
    loadInitial: () => current().loadInitial(),
    loadMore: () => current().loadMore(),
    continueAutoLoad: () => current().continueAutoLoad(),
    softRefresh: (options?: { preservePagination?: boolean }) => current().softRefresh(options),
    clear: () => current().clear(),
    invalidate: () => current().invalidate(),
    reshuffle: () => current().reshuffle()
  } satisfies ContentFeedHandle
  return { ...result, recommendations: recommended }
}
