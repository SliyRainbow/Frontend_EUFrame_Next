import { computed, ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useRequestScope } from '../ui/useRequestScope'
import {
  fetchEvaluationSummary,
  fetchProductEvaluations,
  type EvaluationPage
} from '../../features/commerce/api/productEvaluation'
import type { EvaluationFilter, EvaluationSummary, PublicEvaluation } from '../../features/commerce/model/evaluation'

export interface UseProductEvaluationsOptions {
  pageSize?: number
  /** 测试注入用；生产走默认 fetcher。 */
  pageLoader?: (productId: string, filter: EvaluationFilter, page: number, size: number) =>
  Promise<EvaluationPage<PublicEvaluation>>
  summaryLoader?: (productId: string) => Promise<EvaluationSummary>
}

const DEFAULT_PAGE_SIZE = 10

/**
 * 商品页上的评价：汇总 + 按筛选分页的列表。
 *
 * <p>客户端加载：评价在详情页的折叠线以下，商品详情本身也是进页后才取的，
 * 为它单独做服务端渲染不划算。</p>
 *
 * <p>请求属于当前商品和筛选；切换或卸载时取消旧请求。首屏失败提供重试，
 * 翻页失败保留已有列表，点“查看更多”可重试。</p>
 */
export function useProductEvaluations(options: UseProductEvaluationsOptions = {}) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE
  const loadPage = (id: string, filter: EvaluationFilter, page: number, signal: AbortSignal) => options.pageLoader
    ? options.pageLoader(id, filter, page, pageSize)
    : fetchProductEvaluations(id, { filter, page, size: pageSize }, { apiBase, signal })
  const loadSummary = (id: string, signal: AbortSignal) => options.summaryLoader
    ? options.summaryLoader(id)
    : fetchEvaluationSummary(id, { apiBase, signal })

  const summary = ref<EvaluationSummary | null>(null)
  const items = ref<PublicEvaluation[]>([])
  const filter = ref<EvaluationFilter>('all')
  const page = ref(0)
  const totalPages = ref(0)
  const loading = ref(false)
  const loadingMore = ref(false)
  const loaded = ref(false)
  const failed = ref(false)
  const productId = ref('')
  const identity = computed(() => JSON.stringify([productId.value, filter.value]))
  const pages = useRequestScope(identity)
  const summaries = useRequestScope(productId)
  watch(identity, () => {
    items.value = []
    page.value = totalPages.value = 0
    loading.value = loadingMore.value = loaded.value = failed.value = false
  }, { flush: 'sync' })

  const hasMore = computed(() => loaded.value && page.value < totalPages.value)

  /** 进页：汇总与第一页并行取。汇总失败不连累列表，反之亦然——两块各自显示各自的状态。 */
  async function load(id: string) {
    if (productId.value !== id) {
      productId.value = id
      summary.value = null
      filter.value = 'all'
    }
    await Promise.all([refreshSummary(), reload()])
  }

  async function refreshSummary() {
    if (!productId.value) return
    const request = summaries.begin(true)
    try {
      const result = await loadSummary(productId.value, request.signal)
      if (request.current()) summary.value = result
    } catch {
      // 汇总缺席时标题不带条数、chip 不带数字，列表照常可用
    } finally { request.finish() }
  }

  async function reload() {
    if (!productId.value) return
    const request = pages.begin(true)
    failed.value = false
    loadingMore.value = false
    loading.value = true
    try {
      const result = await loadPage(productId.value, filter.value, 1, request.signal)
      if (!request.current()) return
      items.value = result.content
      page.value = 1
      totalPages.value = result.totalPages
      loaded.value = true
    } catch {
      if (request.current()) failed.value = true
    } finally {
      if (request.current()) loading.value = false
      request.finish()
    }
  }

  async function loadMore() {
    if (!productId.value || loadingMore.value || loading.value || !hasMore.value) return
    const request = pages.begin()
    loadingMore.value = true
    try {
      const next = page.value + 1
      const result = await loadPage(productId.value, filter.value, next, request.signal)
      // 等待期间换了筛选：这一页属于旧列表，丢弃
      if (!request.current()) return
      items.value = [...items.value, ...result.content]
      page.value = next
      totalPages.value = result.totalPages
    } catch {
      // 已有的几条留着，按钮还在，点一下就是重试
    } finally {
      if (request.current()) loadingMore.value = false
      request.finish()
    }
  }

  function switchFilter(next: EvaluationFilter) {
    if (filter.value === next) return
    filter.value = next
    items.value = []
    return reload()
  }

  return { summary, items, filter, loading, loadingMore, loaded, failed, hasMore, load, reload, loadMore, switchFilter }
}

/** 页面持有、传给评价区与购买面板共用的那份状态。 */
export type ProductEvaluationsState = ReturnType<typeof useProductEvaluations>
