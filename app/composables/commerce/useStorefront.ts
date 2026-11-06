import { computed, ref, watch, type Ref } from 'vue'
import { useAsyncData, useRuntimeConfig } from '#imports'
import { useRequestScope } from '../ui/useRequestScope'
import { AUTO_LOAD_MAX_ITEMS } from '../content/content-feed-runtime'
import {
  fetchStorefrontCategories,
  fetchStorefrontProducts,
  type StorefrontProductPage,
  type StorefrontProductQuery
} from '../../features/commerce/api/storefront'
import type { ProductCategoryOption, StorefrontProduct, StorefrontSort } from '../../features/commerce/model/storefront'

export interface UseStorefrontOptions {
  pageSize?: number
  /** 测试注入用；生产走默认 fetcher。 */
  loader?: (params: StorefrontProductQuery) => Promise<StorefrontProductPage>
  categoryLoader?: () => Promise<ProductCategoryOption[]>
}

const DEFAULT_PAGE_SIZE = 20

interface StorefrontTail {
  items: StorefrontProduct[]
  page: number
  totalPages: number
  totalElements: number
}

/**
 * 店面的浏览状态。
 *
 * <p><strong>筛选条件由调用方以 ref 传入，不在这里持有</strong>：它们来自 URL 查询串
 * （`/market?category=&sort=&keyword=`）。这样首屏能在服务端复现同一份列表，
 * 搜索结果页也才是可分享、可收藏、可后退的——把条件藏在组件内部状态里，
 * 这三件事一件都做不到。</p>
 *
 * <p>首屏走 `useAsyncData`（与 `useForumTopics`/`useContentFeed` 同一策略）：
 * SSR 直出第一页，避免首帧闪空态；条件变化触发 refresh，`dedupe:'cancel'` 掐掉在途请求。
 * 翻页增量不进快照——payload 只承载第一页，深翻的数据留在客户端内存的 `tail` 里，
 * 第一页被替换（换条件/刷新）时整体丢弃。</p>
 *
 * <p>对外的名字（items / pending / loaded / hasMore / loadingMore / loadMore /
 * autoLoadExhausted / continueAutoLoad）刻意与 `useContentFeed` 一致，页面因此能直接接
 * `InfiniteScrollSentinel`。但**没有复用它本身**——那个绑死了内容接口的游标形状，
 * 店面是 offset 分页的 `PageResult`，硬套只会两头别扭。</p>
 *
 * <p>失败不在这里提示——`unwrap` 已经把 ApiError 交给全局错误钩子弹 toast。</p>
 */
export function useStorefront(
  categoryId: Ref<string | null>,
  sort: Ref<StorefrontSort>,
  keyword: Ref<string | null>,
  options: UseStorefrontOptions = {}
) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE

  const load = (params: StorefrontProductQuery, signal?: AbortSignal) => options.loader
    ? options.loader(params) : fetchStorefrontProducts(params, { apiBase, signal })
  const loadCategories = options.categoryLoader ?? (() => fetchStorefrontCategories({ apiBase }))

  /** 当前条件的完整查询参数；首屏与续页只差页码。 */
  function queryFor(targetPage: number): StorefrontProductQuery {
    return {
      categoryId: categoryId.value,
      sort: sort.value,
      keyword: keyword.value,
      page: targetPage,
      size: pageSize
    }
  }

  const { data, pending, refresh: execute } = useAsyncData<StorefrontProductPage | null>(
    'storefront-products',
    () => load(queryFor(1)),
    { lazy: true, dedupe: 'cancel', default: () => null }
  )

  /** 深翻状态；null 表示未翻页，页码与总数以第一页快照为准。 */
  const tail = ref<StorefrontTail | null>(null)
  const loadingMore = ref(false)
  const autoLoadCeiling = ref(AUTO_LOAD_MAX_ITEMS)
  const identity = computed(() => JSON.stringify([categoryId.value, sort.value, keyword.value]))
  const tailRequests = useRequestScope(identity)

  // 第一页快照被替换（换条件/刷新）时丢弃深翻缓存，并把自动翻页配额还原
  watch([data, identity], () => {
    tailRequests.invalidate()
    loadingMore.value = false
    tail.value = null
    autoLoadCeiling.value = AUTO_LOAD_MAX_ITEMS
  }, { flush: 'sync' })
  watch([categoryId, sort, keyword], () => { void execute({ dedupe: 'cancel' }) })

  const items = computed(() => [...(data.value?.content ?? []), ...(tail.value?.items ?? [])])
  const totalElements = computed(() => data.value?.totalElements ?? 0)
  const totalPages = computed(() => data.value?.totalPages ?? 0)

  /**
   * 是否已经拿到过一份结果。
   *
   * <p>判据是"数据到了没"而不是 `pending`：SSR 阶段 `pending` 就是 false，
   * 拿它当首屏判据会让服务端把页面渲染成空网格——「明明有商品却先说没有」。</p>
   */
  const loaded = computed(() => data.value !== null)
  const hasMore = computed(() => (tail.value?.page ?? 1) < totalPages.value)
  const isEmpty = computed(() => loaded.value && items.value.length === 0)
  /**
   * 累积到窗口上限后停止自动翻页，改由用户显式点"继续加载"。
   * 无上限的无限滚动会让 DOM 与内存无界增长；上限与内容页共用同一个常量。
   */
  const autoLoadExhausted = computed(() =>
    hasMore.value && items.value.length >= autoLoadCeiling.value)

  async function loadMore() {
    const base = data.value
    if (!base || !hasMore.value || loadingMore.value || pending.value) return
    const request = tailRequests.begin()
    loadingMore.value = true
    try {
      const next = (tail.value?.page ?? 1) + 1
      const result = await load(queryFor(next), request.signal)
      // 等待期间第一页快照已被替换（换了条件）则丢弃本次结果
      if (!request.current() || data.value !== base) return
      tail.value = {
        items: [...(tail.value?.items ?? []), ...result.content],
        page: next,
        totalPages: result.totalPages,
        totalElements: result.totalElements
      }
    } finally {
      if (request.current()) loadingMore.value = false
      request.finish()
    }
  }

  /** 用户点了"继续加载"：把上限往上抬一个窗口，而不是彻底取消上限。 */
  function continueAutoLoad() {
    autoLoadCeiling.value = items.value.length + AUTO_LOAD_MAX_ITEMS
    return loadMore()
  }

  /**
   * 筛选用的分类。也走 useAsyncData：分类 chip 是首屏结构的一部分，
   * 客户端再取会让那两排在水合后才蹦出来，把下方的商品网格整体顶下去。
   */
  const { data: categoryData } = useAsyncData<ProductCategoryOption[]>(
    'storefront-categories',
    () => loadCategories(),
    { default: () => [] }
  )

  return {
    items,
    categories: computed(() => categoryData.value ?? []),
    pending,
    loadingMore: computed(() => loadingMore.value),
    loaded,
    hasMore,
    isEmpty,
    totalElements,
    autoLoadExhausted,
    loadMore,
    continueAutoLoad,
    refresh: () => execute({ dedupe: 'cancel' })
  }
}
