import { computed, ref, watch, type Ref } from 'vue'
import { useAsyncData, useRuntimeConfig } from '#imports'
import { useRequestScope } from '../ui/useRequestScope'
import { AUTO_LOAD_MAX_ITEMS } from '../content/feedRuntime'
import { ApiError } from '../../services/http'
import {
  fetchStorefrontCategories,
  fetchStorefrontProducts,
  type StorefrontProductPage,
  type StorefrontProductQuery
} from '../../features/commerce/api/storefront'
import {
  parseStorefrontFilters,
  validateStorefrontPriceRange,
  type ProductCategoryOption,
  type StorefrontCurrencyType,
  type StorefrontFilterState,
  type StorefrontPriceRangeValidation,
  type StorefrontProduct,
  type StorefrontSort
} from '../../features/commerce/model/storefront'

export {
  parseStorefrontFilters,
  validateStorefrontPriceRange,
  type StorefrontCurrencyType,
  type StorefrontFilterState,
  type StorefrontPriceRangeValidation
}

export interface UseStorefrontOptions {
  merchantId?: Ref<string | null>
  currencyType?: Ref<StorefrontCurrencyType | null>
  minPrice?: Ref<number | null>
  maxPrice?: Ref<number | null>
  inStockOnly?: Ref<boolean>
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
 * 根据外部筛选条件维护店面列表和分页状态。
 *
 * 首屏由 useAsyncData 提供，后续页保存在客户端；筛选变化时清理追加页并使旧请求失效。
 * 加载、错误和自动续载状态使用列表组件的统一接口。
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

  function pageError(reason: unknown): never {
    if (reason instanceof ApiError) reason.silent = true
    throw reason
  }
  const load = (params: StorefrontProductQuery, signal?: AbortSignal) => (options.loader
    ? options.loader(params)
    : fetchStorefrontProducts(params, { apiBase, signal })).catch(pageError)
  const loadCategories = (signal?: AbortSignal) => (options.categoryLoader
    ? options.categoryLoader()
    : fetchStorefrontCategories({ apiBase, signal })).catch(pageError)

  /** 当前条件的完整查询参数；首屏与续页只差页码。 */
  function queryFor(targetPage: number): StorefrontProductQuery {
    return {
      ...(options.merchantId ? { merchantId: options.merchantId.value } : {}),
      categoryId: categoryId.value,
      sort: sort.value,
      keyword: keyword.value,
      ...(options.currencyType?.value ? { currencyType: options.currencyType.value } : {}),
      ...(options.minPrice?.value != null ? { minPrice: options.minPrice.value } : {}),
      ...(options.maxPrice?.value != null ? { maxPrice: options.maxPrice.value } : {}),
      ...(options.inStockOnly?.value ? { inStockOnly: true } : {}),
      page: targetPage,
      size: pageSize
    }
  }

  const { data, pending: productsPending, error: productsError, refresh: execute } = useAsyncData<StorefrontProductPage | null>(
    options.merchantId ? computed(() => `storefront-products:shop:${options.merchantId!.value}`) : 'storefront-products',
    (_app, context) => load(queryFor(1), context.signal),
    { lazy: true, dedupe: 'cancel', default: () => null }
  )

  /** 深翻状态；null 表示未翻页，页码与总数以第一页快照为准。 */
  const tail = ref<StorefrontTail | null>(null)
  const loadingMore = ref(false)
  const loadMoreError = ref<unknown>(null)
  const autoLoadCeiling = ref(AUTO_LOAD_MAX_ITEMS)
  const filterKey = computed(() => JSON.stringify([
    categoryId.value,
    sort.value,
    keyword.value,
    options.currencyType?.value ?? null,
    options.minPrice?.value ?? null,
    options.maxPrice?.value ?? null,
    options.inStockOnly?.value ?? false
  ]))
  const identity = computed(() => JSON.stringify([options.merchantId?.value, filterKey.value]))
  const tailRequests = useRequestScope(identity)

  // 第一页快照被替换（换条件/刷新）时丢弃深翻缓存，并把自动翻页配额还原
  watch([data, identity], () => {
    tailRequests.invalidate()
    loadingMore.value = false
    loadMoreError.value = null
    tail.value = null
    autoLoadCeiling.value = AUTO_LOAD_MAX_ITEMS
  }, { flush: 'sync' })
  watch(filterKey, () => { void execute({ dedupe: 'cancel' }) })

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
  const isEmpty = computed(() => loaded.value && !error.value && items.value.length === 0)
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
    loadMoreError.value = null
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
    } catch (reason) {
      if (!request.current()) return
      loadMoreError.value = reason
      throw reason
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
  const { data: categoryData, pending: categoriesPending, error: categoryError, refresh: refreshCategories } = useAsyncData<ProductCategoryOption[]>(
    'storefront-categories',
    (_app, context) => loadCategories(context.signal),
    { default: () => [] }
  )
  const pending = computed(() => productsPending.value || categoriesPending.value)
  const error = computed(() => productsError.value || categoryError.value)

  return {
    items,
    categories: computed(() => categoryData.value ?? []),
    pending,
    error,
    loadingMore: computed(() => loadingMore.value),
    loadMoreError: computed(() => loadMoreError.value),
    loaded,
    hasMore,
    isEmpty,
    totalElements,
    autoLoadExhausted,
    loadMore,
    continueAutoLoad,
    refresh: async () => {
      await Promise.all([execute({ dedupe: 'cancel' }), ...(categoryError.value ? [refreshCategories({ dedupe: 'cancel' })] : [])])
    }
  }
}
