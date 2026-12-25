/**
 * 后台内容列表：待审队列（新投稿与修订稿排在一起，先提交的在前）与按状态查看的全部作品。
 * 支持按内容分区（VIDEO/MUSIC/GALLERY/LITERATURE/GAME）与送审性质（SUBMISSION/REVISION）细筛。
 */
import { computed, ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { fetchAdminContentList, fetchReviewQueue } from '../../features/content/api/review'
import type { ContentType } from '../../features/content/api/taxonomy'
import type { ArticleStatus } from '../../features/content/model/article'
import type { AdminContentItem, ReviewQueueItem, ReviewSubject } from '../../features/content/model/review'
import type { SpringPage } from '../../services/http'

export type AdminContentView = 'queue' | 'all' | 'published' | 'rejected'

export const ADMIN_CONTENT_VIEWS: readonly AdminContentView[] = ['queue', 'all', 'published', 'rejected']

const STATUS_OF_VIEW: Partial<Record<AdminContentView, ArticleStatus>> = { published: 'PUBLISHED', rejected: 'REJECTED' }
const PAGE_SIZE = 20

export function useAdminContentList() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const view = ref<AdminContentView>('queue')
  const typeFilter = ref<ContentType | ''>('')
  const subjectFilter = ref<ReviewSubject | ''>('')
  /** 标题关键词，只用于作品列表 */
  const keyword = ref('')
  const currentPage = ref(1)
  const queue = ref<SpringPage<ReviewQueueItem> | null>(null)
  const works = ref<SpringPage<AdminContentItem> | null>(null)
  const pending = ref(false)
  const { sessionKey } = useAuthSession()
  const identity = computed(() => JSON.stringify([
    sessionKey.value,
    view.value,
    typeFilter.value,
    subjectFilter.value,
    keyword.value,
    currentPage.value
  ]))
  const reads = useRequestScope(identity)
  const decisions = useRequestScope(sessionKey)
  watch(sessionKey, () => {
    queue.value = works.value = null
    typeFilter.value = ''
    subjectFilter.value = ''
    keyword.value = ''
    currentPage.value = 1
    pending.value = false
  }, { flush: 'sync' })

  const page = computed(() => view.value === 'queue' ? queue.value : works.value)
  const queueItems = computed(() => queue.value?.content ?? [])
  const workItems = computed(() => works.value?.content ?? [])
  const totalElements = computed(() => page.value?.totalElements ?? 0)
  const totalPages = computed(() => page.value?.totalPages ?? 0)

  /** 只认最后一次请求的结果：连续切换筛选时，先发出的请求晚回来不能盖掉后来的 */
  async function load() {
    const request = reads.begin(true)
    pending.value = true
    try {
      if (view.value === 'queue') {
        const result = await fetchReviewQueue({
          ...(typeFilter.value ? { type: typeFilter.value } : {}),
          ...(subjectFilter.value ? { subject: subjectFilter.value } : {}),
          page: currentPage.value,
          size: PAGE_SIZE
        }, { apiBase, signal: request.signal })
        if (request.current()) queue.value = result
      } else {
        const result = await fetchAdminContentList({
          ...(typeFilter.value ? { type: typeFilter.value } : {}),
          status: STATUS_OF_VIEW[view.value],
          keyword: keyword.value.trim() || undefined,
          page: currentPage.value,
          size: PAGE_SIZE
        }, { apiBase, signal: request.signal })
        if (request.current()) works.value = result
      }
    } catch (error) {
      if (request.current()) throw error
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  function setView(next: AdminContentView) {
    view.value = next
    currentPage.value = 1
    return load()
  }

  function setTypeFilter(next: ContentType | '') {
    typeFilter.value = next
    currentPage.value = 1
    return load()
  }

  function setSubjectFilter(next: ReviewSubject | '') {
    subjectFilter.value = next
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
    const request = decisions.begin(true)
    try {
      await load()
      if (!request.current() || view.value !== 'queue') return null
      if (!queueItems.value.length && currentPage.value > 1) {
        currentPage.value -= 1
        await load()
      }
      return request.current() ? queueItems.value.find(item => item.id !== processedId) ?? null : null
    } finally { request.finish() }
  }

  return {
    view,
    typeFilter,
    subjectFilter,
    keyword,
    currentPage,
    queueItems,
    workItems,
    totalElements,
    totalPages,
    pending,
    load,
    setView,
    setTypeFilter,
    setSubjectFilter,
    search,
    goToPage,
    reloadQueueAndFindNext
  }
}
