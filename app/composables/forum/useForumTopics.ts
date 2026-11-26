import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import { useAsyncData, useRequestFetch, useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { AUTO_LOAD_MAX_ITEMS } from '../content/content-feed-runtime'
import { ApiError, type Fetcher } from '../../services/http'
import {
  fetchForumTopics,
  type ForumTopicPage,
  type ForumTopicFilter,
  type ForumTopicSort,
  type ForumTopicSummary
} from '../../features/forum/api/forum'

interface TopicSnapshot {
  owner: string
  page: ForumTopicPage
}

interface TopicTail {
  items: ForumTopicSummary[]
  nextCursor: string | null
  hasMore: boolean
}

/** 帖子首屏由 SSR 提供；分页和重试结果仅对当前账号、版块及筛选条件生效。 */
export function useForumTopics(
  board: Ref<string | null>,
  sort: Ref<ForumTopicSort>,
  filter: Ref<ForumTopicFilter>,
  subject?: Ref<string | null>
) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const requestFetch = import.meta.server ? useRequestFetch() as Fetcher : undefined
  const { sessionKey } = useAuthSession()
  const identity = computed(() => JSON.stringify([sessionKey.value, board.value, sort.value, filter.value, subject?.value ?? null]))
  const tailRequests = useRequestScope(identity)
  const previousSnapshot = shallowRef<TopicSnapshot | null>(null)
  const tail = shallowRef<TopicTail | null>(null)
  const loadingMore = ref(false)
  const loadMoreError = ref<unknown>(null)
  const autoLoadCeiling = ref(AUTO_LOAD_MAX_ITEMS)

  function query() {
    return { board: board.value ?? undefined, sort: sort.value, filter: filter.value, subject: subject?.value ?? undefined }
  }

  function pageError(reason: unknown): never {
    if (reason instanceof ApiError) reason.silent = true
    throw reason
  }

  const { data, pending, error, refresh: execute } = useAsyncData<TopicSnapshot | null>(
    computed(() => `forum-topics:${identity.value}`),
    async (_app, context) => {
      const owner = identity.value
      const page = await fetchForumTopics(query(), { apiBase, fetcher: requestFetch, signal: context.signal }).catch(pageError)
      return { owner, page }
    },
    { lazy: true, dedupe: 'cancel', default: () => null }
  )

  const snapshot = computed(() => {
    const current = data.value?.owner === identity.value ? data.value : previousSnapshot.value
    return current?.owner === identity.value ? current : null
  })

  function cancelPagination() {
    tailRequests.invalidate()
    loadingMore.value = false
    loadMoreError.value = null
  }

  watch(identity, () => {
    cancelPagination()
    previousSnapshot.value = null
    tail.value = null
    autoLoadCeiling.value = AUTO_LOAD_MAX_ITEMS
  }, { flush: 'sync' })

  watch(data, value => {
    if (!value || value.owner !== identity.value) return
    previousSnapshot.value = value
    cancelPagination()
    tail.value = null
    autoLoadCeiling.value = AUTO_LOAD_MAX_ITEMS
  }, { immediate: true, flush: 'sync' })

  const pagination = computed(() => tail.value ?? snapshot.value?.page)
  const items = computed(() => [...(snapshot.value?.page.items ?? []), ...(tail.value?.items ?? [])])

  async function refresh() {
    if (pending.value) return
    cancelPagination()
    await execute({ dedupe: 'cancel' })
  }

  async function loadMore() {
    const base = snapshot.value
    const cursor = pagination.value?.nextCursor
    if (!base || !pagination.value?.hasMore || !cursor || loadingMore.value || pending.value) return
    const request = tailRequests.begin()
    loadingMore.value = true
    try {
      const page = await fetchForumTopics(
        { ...query(), cursor }, { apiBase, signal: request.signal }
      ).catch(pageError)
      if (!request.current() || snapshot.value !== base) return
      const knownIds = new Set([...base.page.pinned, ...items.value].map(topic => topic.id))
      const additions = page.items.filter(topic => {
        if (knownIds.has(topic.id)) return false
        knownIds.add(topic.id)
        return true
      })
      tail.value = {
        items: [...(tail.value?.items ?? []), ...additions],
        nextCursor: page.nextCursor,
        hasMore: page.hasMore
      }
      loadMoreError.value = null
    } catch (reason) {
      if (request.current()) loadMoreError.value = reason
    } finally {
      if (request.current()) loadingMore.value = false
      request.finish()
    }
  }

  async function continueAutoLoad() {
    autoLoadCeiling.value += AUTO_LOAD_MAX_ITEMS
    await loadMore()
  }

  return {
    pinned: computed(() => snapshot.value?.page.pinned ?? []),
    items,
    hasMore: computed(() => pagination.value?.hasMore ?? false),
    autoLoadExhausted: computed(() => items.value.length >= autoLoadCeiling.value),
    loaded: computed(() => snapshot.value !== null),
    pending,
    loadingMore: computed(() => loadingMore.value),
    loadMoreError: computed(() => loadMoreError.value),
    error,
    refresh,
    loadMore,
    continueAutoLoad
  }
}
