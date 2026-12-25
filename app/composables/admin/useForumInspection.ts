import { ref, shallowRef, watch } from 'vue'
import { useRequestScope } from '../ui/useRequestScope'
import { ApiError, type SpringPage } from '../../services/http'

/** 切换帖子时取消过期请求，续页失败时保留已加载的历史记录。 */
export function useForumInspectionPage<T extends { id: string }>(
  identity: () => string,
  fetchPage: (page: number, signal: AbortSignal) => Promise<SpringPage<T>>
) {
  const requests = useRequestScope(identity)
  const rows = shallowRef<T[]>([])
  const total = ref<number>()
  const pending = ref(false)
  const failed = ref(false)
  const hasMore = ref(false)
  let nextPage = 1

  async function load() {
    if (pending.value || !identity()) return
    const request = requests.begin(true)
    pending.value = true
    try {
      const result = await fetchPage(nextPage, request.signal)
      if (!request.current()) return
      const seen = new Set(rows.value.map(item => item.id))
      rows.value = [...rows.value, ...result.content.filter(item => !seen.has(item.id))]
      total.value = result.totalElements
      hasMore.value = result.content.length > 0 && nextPage < result.totalPages
      nextPage++
      failed.value = false
    } catch (error) {
      if (error instanceof ApiError) error.silent = true
      if (request.current()) failed.value = true
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  watch(identity, () => {
    rows.value = []
    total.value = undefined
    pending.value = failed.value = hasMore.value = false
    nextPage = 1
    void load()
  }, { immediate: true })
  return { rows, total, pending, failed, hasMore, load }
}
