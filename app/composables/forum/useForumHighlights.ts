import { computed } from 'vue'
import { useAsyncData, useRequestFetch, useRuntimeConfig } from '#imports'
import { ApiError, type Fetcher } from '../../services/http'
import { fetchForumHighlights } from '../../features/forum/api/forum-highlights'

/** 首页精选只读取公开可见内容；其加载与失败不阻断发帖及讨论列表。 */
export function useForumHighlights() {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const fetcher = import.meta.server ? useRequestFetch() as Fetcher : undefined
  const { data, pending, error, refresh } = useAsyncData('forum-home-highlights', async (_app, context) => {
    try {
      return await fetchForumHighlights({ apiBase, fetcher, signal: context.signal })
    } catch (reason) {
      if (reason instanceof ApiError) reason.silent = true
      throw reason
    }
  }, { lazy: true, default: () => [], dedupe: 'defer' })
  return { items: computed(() => data.value ?? []), pending, error, refresh }
}
