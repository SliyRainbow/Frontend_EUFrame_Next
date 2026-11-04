import { computed, ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import {
  fetchEvaluationSummary,
  fetchProductEvaluations,
  type EvaluationPage
} from '../../features/commerce/api/product-evaluation'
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
 * <p>换筛选时丢弃在途结果：先点「差评」再立刻点「有图」，慢回来的差评列表不能盖掉有图列表。
 * 用递增的请求序号判断，而不是比较筛选值——同一个筛选连点两次也是两次请求。</p>
 *
 * <p>失败不往外抛：接口错误已由全局错误钩子弹过 toast，这里只负责把状态摆对——
 * 列表取不到就退回骨架屏（与站内详情页"取不到就停在骨架"的约定一致），
 * 翻页取不到就留着已有的几条和"查看更多"按钮，点一下就是重试。</p>
 */
export function useProductEvaluations(options: UseProductEvaluationsOptions = {}) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE
  const loadPage = options.pageLoader
    ?? ((productId, filter, page, size) => fetchProductEvaluations(productId, { filter, page, size }, { apiBase }))
  const loadSummary = options.summaryLoader ?? ((productId) => fetchEvaluationSummary(productId, { apiBase }))

  const summary = ref<EvaluationSummary | null>(null)
  const items = ref<PublicEvaluation[]>([])
  const filter = ref<EvaluationFilter>('all')
  const page = ref(0)
  const totalPages = ref(0)
  const loading = ref(false)
  const loadingMore = ref(false)
  const loaded = ref(false)
  let productId = ''
  let requestSeq = 0

  const hasMore = computed(() => loaded.value && page.value < totalPages.value)

  /** 进页：汇总与第一页并行取。汇总失败不连累列表，反之亦然——两块各自显示各自的状态。 */
  async function load(id: string) {
    productId = id
    await Promise.all([refreshSummary(), reload()])
  }

  async function refreshSummary() {
    if (!productId) return
    try {
      summary.value = await loadSummary(productId)
    } catch {
      // 汇总缺席时标题不带条数、chip 不带数字，列表照常可用
    }
  }

  async function reload() {
    if (!productId) return
    const seq = ++requestSeq
    loading.value = true
    try {
      const result = await loadPage(productId, filter.value, 1, pageSize)
      if (seq !== requestSeq) return
      items.value = result.content
      page.value = 1
      totalPages.value = result.totalPages
      loaded.value = true
    } catch {
      if (seq === requestSeq) loaded.value = false
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }

  async function loadMore() {
    if (!productId || loadingMore.value || loading.value || !hasMore.value) return
    const seq = requestSeq
    loadingMore.value = true
    try {
      const next = page.value + 1
      const result = await loadPage(productId, filter.value, next, pageSize)
      // 等待期间换了筛选：这一页属于旧列表，丢弃
      if (seq !== requestSeq) return
      items.value = [...items.value, ...result.content]
      page.value = next
      totalPages.value = result.totalPages
    } catch {
      // 已有的几条留着，按钮还在，点一下就是重试
    } finally {
      loadingMore.value = false
    }
  }

  function switchFilter(next: EvaluationFilter) {
    if (filter.value === next) return
    filter.value = next
    items.value = []
    return reload()
  }

  return { summary, items, filter, loading, loadingMore, loaded, hasMore, load, loadMore, switchFilter }
}

/** 页面持有、传给评价区与购买面板共用的那份状态。 */
export type ProductEvaluationsState = ReturnType<typeof useProductEvaluations>
