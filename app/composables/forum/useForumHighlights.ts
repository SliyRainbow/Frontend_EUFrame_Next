import { computed } from 'vue'
import { useAsyncData, useRequestFetch, useRuntimeConfig } from '#imports'
import { ApiError, type Fetcher } from '../../services/http'
import { fetchForumHighlights } from '../../features/forum/api/forum-highlights'
import type { ForumHighlight } from '../../features/forum/model/forum-highlight'

/** 首页精选只读取公开可见内容；其加载与失败由社区首页统一协调。 */
export function useForumHighlights() {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const fetcher = import.meta.server ? useRequestFetch() as Fetcher : undefined
  const { data, pending, error, refresh } = useAsyncData<{ items: ForumHighlight[] } | null>('forum-home-highlights', async (_app, context) => {
    try {
      const items = await fetchForumHighlights({ apiBase, fetcher, signal: context.signal })
      return { items }
    } catch (reason) {
      if (reason instanceof ApiError) reason.silent = true
      throw reason
    }
  }, { lazy: true, default: () => null, dedupe: 'defer' })
  return {
    items: computed(() => data.value?.items ?? []),
    loaded: computed(() => data.value !== null),
    pending,
    error,
    refresh
  }
}
