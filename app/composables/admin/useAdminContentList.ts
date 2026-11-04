/**
 * 后台内容列表：待审队列（新投稿与修订稿排在一起，先提交的在前）与按状态查看的全部作品。
 * 队列按提交先后处理，不做关键词搜索；作品列表可以按标题搜。
 */
import { computed, ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import { fetchAdminContentList, fetchReviewQueue } from '../../features/content/api/content-review'
import type { ArticleStatus } from '../../features/content/model/content-article'
import type { AdminContentItem, ReviewQueueItem } from '../../features/content/model/content-review'
import type { SpringPage } from '../../services/http'

export type AdminContentView = 'queue' | 'all' | 'published' | 'rejected'

export const ADMIN_CONTENT_VIEWS: readonly AdminContentView[] = ['queue', 'all', 'published', 'rejected']

const STATUS_OF_VIEW: Partial<Record<AdminContentView, ArticleStatus>> = { published: 'PUBLISHED', rejected: 'REJECTED' }
const PAGE_SIZE = 20

export function useAdminContentList() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const view = ref<AdminContentView>('queue')
  /** 标题关键词，只用于作品列表 */
  const keyword = ref('')
  const currentPage = ref(1)
  const queue = ref<SpringPage<ReviewQueueItem> | null>(null)
  const works = ref<SpringPage<AdminContentItem> | null>(null)
  const pending = ref(false)
  let latestRequest = 0

  const page = computed(() => view.value === 'queue' ? queue.value : works.value)
  const queueItems = computed(() => queue.value?.content ?? [])
  const workItems = computed(() => works.value?.content ?? [])
  const totalElements = computed(() => page.value?.totalElements ?? 0)
  const totalPages = computed(() => page.value?.totalPages ?? 0)

  /** 只认最后一次请求的结果：连续切换筛选时，先发出的请求晚回来不能盖掉后来的 */
  async function load() {
    const request = ++latestRequest
    pending.value = true
    try {
      if (view.value === 'queue') {
        const result = await fetchReviewQueue({ page: currentPage.value, size: PAGE_SIZE }, { apiBase })
        if (request === latestRequest) queue.value = result
      } else {
        const result = await fetchAdminContentList({
          status: STATUS_OF_VIEW[view.value],
          keyword: keyword.value.trim() || undefined,
          page: currentPage.value,
          size: PAGE_SIZE
        }, { apiBase })
        if (request === latestRequest) works.value = result
      }
    } finally {
      if (request === latestRequest) pending.value = false
    }
  }

  function setView(next: AdminContentView) {
    view.value = next
    currentPage.value = 1
    return load()
  }

  /** 搜索总是回到第一页：留在第 5 页搜新词大概率是空列表 */
  function search(next: string) {
    keyword.value = next
    currentPage.value = 1
    return load()
  }

  function goToPage(next: number) {
    currentPage.value = next
    return load()
  }

  /**
   * 处理完一篇后刷新队列，给出下一篇（跳过刚处理的那一篇，以防它还没从队列里消失）；
   * 这一页处理空了就回到上一页再找。
   */
  async function reloadQueueAndFindNext(processedId: string): Promise<ReviewQueueItem | null> {
    await load()
    if (view.value !== 'queue') return null
    if (!queueItems.value.length && currentPage.value > 1) {
      currentPage.value -= 1
      await load()
    }
    return queueItems.value.find(item => item.id !== processedId) ?? null
  }

  return {
    view,
    keyword,
    currentPage,
    queueItems,
    workItems,
    totalElements,
    totalPages,
    pending,
    load,
    setView,
    search,
    goToPage,
    reloadQueueAndFindNext
  }
}
