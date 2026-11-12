/**
 * 帖子流：按 (版块, 栏目筛选, 排序) 维度加载 + 游标翻页。
 *
 * 首屏走 useAsyncData（与文章列表页的 useContentFeed 同一策略）：
 *   - SSR 直出第一页数据，避免首帧闪现空态；
 *   - 客户端路由切换时 lazy 进页，pending 立即为 true，由页面骨架屏兜底；
 *   - 切换版块/排序触发 refresh，dedupe:'cancel' 中断在途请求，无竞态。
 *
 * 翻页增量不进 useAsyncData 快照：payload 只承载第一页，深翻的数据留在
 * tailPage（客户端内存），第一页快照被替换（维度切换/刷新）时整体丢弃。
 */
import { computed, ref, watch, type Ref } from 'vue'
import { useAsyncData, useRuntimeConfig } from '#imports'
import {
  fetchForumTopics,
  type ForumTopicPage,
  type ForumTopicFilter,
  type ForumTopicSort,
  type ForumTopicSummary
} from '../../features/forum/api/forum'

interface ForumTopicTail {
  items: ForumTopicSummary[]
  nextCursor: string | null
  hasMore: boolean
}

export function useForumTopics(
  board: Ref<string | null>,
  sort: Ref<ForumTopicSort>,
  filter: Ref<ForumTopicFilter>
) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  /** 深翻状态；null 表示未翻页，游标/hasMore 以第一页快照为准 */
  const tailPage = ref<ForumTopicTail | null>(null)
  const loadingMore = ref(false)

  const { data, pending, error, refresh: execute } = useAsyncData<ForumTopicPage | null>(
    'forum-topics',
    (_app, context: { signal: AbortSignal }) => fetchForumTopics(
      { board: board.value ?? undefined, sort: sort.value, filter: filter.value },
      { apiBase, signal: context.signal }
    ),
    { lazy: true, dedupe: 'cancel', default: () => null }
  )

  // 第一页快照被替换（维度切换/刷新）时丢弃深翻缓存
  watch(data, () => { tailPage.value = null })
  watch([board, sort, filter], () => { void refresh() })

  /** 当前分页游标来源：翻过页用 tailPage，否则用第一页快照 */
  const pagination = computed(() => tailPage.value ?? data.value)

  async function refresh() {
    await execute({ dedupe: 'cancel' })
  }

  async function loadMore() {
    const base = data.value
    const cursor = pagination.value?.nextCursor
    if (!base || !pagination.value?.hasMore || !cursor || loadingMore.value || pending.value) return
    loadingMore.value = true
    try {
      const page = await fetchForumTopics(
        { board: board.value ?? undefined, sort: sort.value, filter: filter.value, cursor },
        { apiBase }
      )
      // 等待期间第一页快照已被替换（维度切换）则丢弃本次结果
      if (data.value !== base) return
      tailPage.value = {
        items: [...(tailPage.value?.items ?? []), ...page.items],
        nextCursor: page.nextCursor,
        hasMore: page.hasMore
      }
    } finally {
      loadingMore.value = false
    }
  }

  const errorMessage = computed(() => {
    if (!error.value) return null
    return error.value instanceof Error ? error.value.message : '帖子加载失败'
  })

  return {
    pinned: computed(() => data.value?.pinned ?? []),
    items: computed(() => [...(data.value?.items ?? []), ...(tailPage.value?.items ?? [])]),
    hasMore: computed(() => pagination.value?.hasMore ?? false),
    pending,
    loadingMore: computed(() => loadingMore.value),
    error: errorMessage,
    refresh,
    loadMore
  }
}
