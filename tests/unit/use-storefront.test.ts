/**
 * 店面浏览的状态机。
 *
 * 重点是无限滚动的翻页语义：追加而不是替换、失败后页码不能悄悄前进、
 * 换条件要清空而不是接在旧列表后面、以及累积到上限后交还控制权。
 *
 * 筛选条件现在由调用方以 ref 传入（页面从 URL 查询串取），所以"换条件"在这里
 * 就是改 ref；"不重复请求相同条件"这类判断归 vue-router 与页面管，不再是本模块的职责。
 */
import { flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import {
  parseStorefrontFilters,
  useStorefront,
  validateStorefrontPriceRange,
  type StorefrontCurrencyType
} from '../../app/composables/commerce/useStorefront'
import type { StorefrontProductPage, StorefrontProductQuery } from '../../app/features/commerce/api/storefront'
import type { StorefrontProduct, StorefrontSort } from '../../app/features/commerce/model/storefront'

function product(id: string): StorefrontProduct {
  return {
    id,
    categoryId: '1',
    title: `商品 ${id}`,
    subtitle: null,
    description: null,
    coverUrl: null,
    videoUrl: null,
    imageUrls: [],
    attributes: [],
    listedAt: '2026-09-20T08:00:00Z',
    merchantId: '11',
    merchantName: '周边小铺', merchantAvatarUrl: null,
    minPriceAmount: '39.90',
    minPricePoints: null,
    originalPoints: null, originalAmount: null,
    skuCount: 1,
    soldOut: false,
    productDiscount: null,
    skus: []
  }
}

function page(content: StorefrontProduct[], totalPages: number): StorefrontProductPage {
  return { content, totalElements: totalPages * 20, totalPages, number: 0, size: 20 }
}

/** 建一套筛选 ref + composable；返回 ref 以便用例直接改条件。 */
function setup(options: Parameters<typeof useStorefront>[3] = {}) {
  const categoryId = ref<string | null>(null)
  const sort = ref<StorefrontSort>('latest')
  const keyword = ref<string | null>(null)
  const state = useStorefront(categoryId, sort, keyword, { categoryLoader: async () => [], ...options })
  return { categoryId, sort, keyword, state }
}

describe('useStorefront', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  it('isolates shop catalog data and preserves its scope on subsequent pages', async () => {
    const loader = vi.fn(async ({ merchantId, page: number }) => page([product(`${merchantId}-${number}`)], 2))
    const first = setup({ merchantId: ref('11'), loader, categoryLoader: async () => [] })
    const second = setup({ merchantId: ref('12'), loader, categoryLoader: async () => [] })
    await flushPromises()
    expect(first.state.items.value.map(item => item.id)).toEqual(['11-1'])
    expect(second.state.items.value.map(item => item.id)).toEqual(['12-1'])
    await first.state.loadMore()
    expect(first.state.items.value.map(item => item.id)).toEqual(['11-1', '11-2'])
    expect(second.state.items.value.map(item => item.id)).toEqual(['12-1'])
    expect(loader).toHaveBeenLastCalledWith(expect.objectContaining({ merchantId: '11', page: 2 }))
  })

  it('reports emptiness only after the first load settles', async () => {
    const { state } = setup({ loader: async () => page([], 0) })

    // 数据还没到时不能说"空"，否则首屏会闪一下空态再换成骨架
    expect(state.isEmpty.value).toBe(false)
    await flushPromises()
    expect(state.isEmpty.value).toBe(true)
  })

  it('reports an initial request failure and recovers through refresh', async () => {
    let offline = true
    const { state } = setup({
      loader: async () => {
        if (offline) throw new Error('storefront offline')
        return page([product('recovered')], 1)
      },
      categoryLoader: async () => []
    })
    await flushPromises()
    expect(state.pending.value).toBe(false)
    expect(state.error.value).toBeTruthy()
    expect(state.loaded.value).toBe(false)
    expect(state.isEmpty.value).toBe(false)
    offline = false
    await state.refresh()
    expect(state.error.value).toBeFalsy()
    expect(state.items.value.map(item => item.id)).toEqual(['recovered'])
  })

  it('retries failed filter categories together with the product list', async () => {
    let offline = true
    const categoryLoader = vi.fn(async () => {
      if (offline) throw new Error('categories offline')
      return [{ id: '1', parentId: null, slug: 'physical', displayName: '实物商品', description: null }]
    })
    const { state } = setup({ loader: async () => page([], 0), categoryLoader })
    await flushPromises()
    expect(state.categories.value).toEqual([])
    offline = false
    await state.refresh()
    expect(categoryLoader).toHaveBeenCalledTimes(2)
    expect(state.categories.value).toHaveLength(1)
    expect(state.isEmpty.value).toBe(true)
  })

  it('appends the next page instead of replacing the list', async () => {
    const { state } = setup({
      loader: async ({ page: p }) => page([product(`${p}a`), product(`${p}b`)], 3)
    })
    await flushPromises()
    await state.loadMore()

    expect(state.items.value.map((item) => item.id)).toEqual(['1a', '1b', '2a', '2b'])
    expect(state.hasMore.value).toBe(true)
  })

  it('stops offering more once the last page is in', async () => {
    const { state } = setup({ loader: async () => page([product('1')], 1) })
    await flushPromises()

    expect(state.hasMore.value).toBe(false)
    await state.loadMore()
    // 已经没有下一页，loadMore 应当直接返回而不是再请求一次
    expect(state.items.value).toHaveLength(1)
  })

  it('does not advance the page number when a load fails', async () => {
    const requested: number[] = []
    let failNext = false
    const { state } = setup({
      loader: async ({ page: p }) => {
        requested.push(p)
        if (failNext) throw new Error('boom')
        return page([product(`${p}`)], 5)
      }
    })
    await flushPromises()

    failNext = true
    await expect(state.loadMore()).rejects.toThrow('boom')
    expect(state.loadMoreError.value).toBeTruthy()
    expect(state.items.value.map(item => item.id)).toEqual(['1'])
    failNext = false
    await state.loadMore()
    expect(state.loadMoreError.value).toBeNull()

    // 失败那次请求的是第 2 页；重试仍应请求第 2 页，而不是跳到第 3 页漏掉一页
    expect(requested).toEqual([1, 2, 2])
    expect(state.loadingMore.value).toBe(false)
  })

  it('refuses concurrent loadMore calls', async () => {
    let calls = 0
    const { state } = setup({
      loader: async ({ page: p }) => { calls += 1; return page([product(`${p}`)], 5) }
    })
    await flushPromises()

    await Promise.all([state.loadMore(), state.loadMore()])

    // 一次首屏 + 一次翻页；并发的第二次应被挡掉，否则同一页会被追加两遍
    expect(calls).toBe(2)
    expect(state.items.value).toHaveLength(2)
  })

  it('clears the deep-paged tail when the category changes', async () => {
    const seen: (string | null | undefined)[] = []
    const { categoryId, state } = setup({
      loader: async (params) => {
        seen.push(params.categoryId)
        return page([product(String(params.categoryId ?? 'all'))], 2)
      }
    })
    await flushPromises()
    await state.loadMore()
    expect(state.items.value).toHaveLength(2)

    categoryId.value = '7'
    await flushPromises()

    // 换分类是换了一份列表，不是翻页；留着旧卡片会让人以为新分类里有这些商品
    expect(state.items.value.map((item) => item.id)).toEqual(['7'])
    expect(seen).toEqual([null, null, '7'])
  })

  it('carries every filter through to the loader', async () => {
    const seen: Array<{ categoryId?: string | null; sort?: string; keyword?: string | null }> = []
    const { categoryId, sort, keyword, state } = setup({
      loader: async (params) => { seen.push(params); return page([], 1) }
    })
    await flushPromises()
    void state

    sort.value = 'price_asc'
    await flushPromises()
    keyword.value = '徽章'
    await flushPromises()
    categoryId.value = '7'
    await flushPromises()

    // 三者互相独立：换分类不清排序与关键词（对齐淘宝"换类目不清排序"）
    expect(seen.at(-1)).toMatchObject({ categoryId: '7', sort: 'price_asc', keyword: '徽章' })
    expect(seen.map((params) => params.sort)).toEqual(['latest', 'price_asc', 'price_asc', 'price_asc'])
  })

  it('replaces the list when the sort changes, instead of appending', async () => {
    const { sort, state } = setup({
      loader: async ({ sort: s, keyword: k }) => page([product(`${s}-${k ?? 'all'}`)], 3)
    })
    await flushPromises()
    await state.loadMore()
    expect(state.items.value).toHaveLength(2)

    sort.value = 'price_desc'
    await flushPromises()

    expect(state.items.value.map((item) => item.id)).toEqual(['price_desc-all'])
    expect(state.loaded.value).toBe(true)

    sort.value = 'sales_desc'
    await flushPromises()
    expect(state.items.value.map((item) => item.id)).toEqual(['sales_desc-all'])

    sort.value = 'rating_desc'
    await flushPromises()
    expect(state.items.value.map((item) => item.id)).toEqual(['rating_desc-all'])
  })

  it('hands control back to the user once the auto-load window is full', async () => {
    // 窗口上限 240（与内容页共用同一常量），每页 120 条，两页正好顶到上限
    const { state } = setup({
      pageSize: 120,
      loader: async ({ page: p }) =>
        page(Array.from({ length: 120 }, (_, index) => product(`${p}-${index}`)), 5)
    })
    await flushPromises()
    expect(state.autoLoadExhausted.value).toBe(false)

    await state.loadMore()
    // 无上限的无限滚动会让 DOM 与内存无界增长，所以累积到 240 条就停下
    expect(state.items.value).toHaveLength(240)
    expect(state.autoLoadExhausted.value).toBe(true)

    await state.continueAutoLoad()
    // 点了「继续加载」后放宽一个窗口继续自动翻页，而不是彻底取消上限
    expect(state.items.value).toHaveLength(360)
    expect(state.autoLoadExhausted.value).toBe(false)
  })

  it('restores the auto-load budget when the filters change', async () => {
    const { sort, state } = setup({
      pageSize: 120,
      loader: async ({ page: p }) =>
        page(Array.from({ length: 120 }, (_, index) => product(`${p}-${index}`)), 5)
    })
    await flushPromises()
    await state.loadMore()
    expect(state.autoLoadExhausted.value).toBe(true)

    sort.value = 'price_asc'
    await flushPromises()

    // 换条件等于重新开始逛，配额要还原；否则换个排序后翻两页就又被拦住了
    expect(state.items.value).toHaveLength(120)
    expect(state.autoLoadExhausted.value).toBe(false)
  })

  it('loads the filter categories alongside the first page', async () => {
    let calls = 0
    const { state } = setup({
      loader: async () => page([], 1),
      categoryLoader: async () => {
        calls += 1
        return [{ id: '1', parentId: null, slug: 'physical', displayName: '实物商品', description: null }]
      }
    })
    await flushPromises()

    // 分类 chip 是首屏结构的一部分，不该等水合后才蹦出来把网格顶下去
    expect(calls).toBe(1)
    expect(state.categories.value).toHaveLength(1)
  })

  it('discards an old next page before the replacement first page has arrived', async () => {
    let finishOld!: (value: StorefrontProductPage) => void
    let finishNew!: (value: StorefrontProductPage) => void
    const { sort, state } = setup({ loader: async params => {
      if (params.sort === 'price_asc') return new Promise(resolve => { finishNew = resolve })
      if (params.page === 2) return new Promise(resolve => { finishOld = resolve })
      return page([product('old-first')], 2)
    } })
    await flushPromises()
    const more = state.loadMore()
    sort.value = 'price_asc'
    await flushPromises()
    finishOld(page([product('old-tail')], 2))
    await more
    expect(state.items.value.map(item => item.id)).not.toContain('old-tail')
    finishNew(page([product('new-first')], 1))
    await flushPromises()
    expect(state.items.value.map(item => item.id)).toEqual(['new-first'])
  })

  it('does not carry a stale pagination failure into a different category', async () => {
    let rejectOld!: (reason: Error) => void
    const { categoryId, state } = setup({ loader: async params => {
      if (params.page === 2) return new Promise((_resolve, reject) => { rejectOld = reject })
      return page([product(params.categoryId ?? 'all')], 2)
    }, categoryLoader: async () => [] })
    await flushPromises()
    const oldPage = state.loadMore()
    categoryId.value = 'new'
    await flushPromises()
    rejectOld(new Error('old category failed'))
    await oldPage
    expect(state.loadMoreError.value).toBeNull()
    expect(state.items.value.map(item => item.id)).toEqual(['new'])
  })

  it('forwards currency, price range, and in-stock filters and resets to page 1 when they change', async () => {
    const seen: StorefrontProductQuery[] = []
    const merchantId = ref<string | null>('11')
    const currencyType = ref<StorefrontCurrencyType | null>(null)
    const minPrice = ref<number | null>(null)
    const maxPrice = ref<number | null>(null)
    const inStockOnly = ref(false)
    const { categoryId, sort, keyword, state } = setup({
      merchantId,
      currencyType,
      minPrice,
      maxPrice,
      inStockOnly,
      loader: async (params) => {
        seen.push(params)
        return page([product(`${params.currencyType ?? 'ALL'}-${params.page}`)], 3)
      }
    })
    await flushPromises()

    categoryId.value = '7'
    sort.value = 'price_asc'
    keyword.value = '徽章'
    await flushPromises()
    await state.loadMore()
    expect(state.items.value).toHaveLength(2)

    currencyType.value = 'POINTS'
    await flushPromises()
    expect(state.items.value.map(item => item.id)).toEqual(['POINTS-1'])
    expect(seen.at(-1)).toMatchObject({
      merchantId: '11',
      categoryId: '7',
      sort: 'price_asc',
      keyword: '徽章',
      currencyType: 'POINTS',
      page: 1
    })

    minPrice.value = 0
    maxPrice.value = 500
    inStockOnly.value = true
    await flushPromises()
    expect(seen.at(-1)).toMatchObject({
      merchantId: '11',
      categoryId: '7',
      sort: 'price_asc',
      keyword: '徽章',
      currencyType: 'POINTS',
      minPrice: 0,
      maxPrice: 500,
      inStockOnly: true,
      page: 1
    })

    await state.loadMore()
    expect(seen.at(-1)).toMatchObject({
      merchantId: '11',
      categoryId: '7',
      sort: 'price_asc',
      keyword: '徽章',
      currencyType: 'POINTS',
      minPrice: 0,
      maxPrice: 500,
      inStockOnly: true,
      page: 2
    })
  })

  it('parses valid URL query filters and safely ignores invalid or inverted values', () => {
    expect(parseStorefrontFilters({
      currencyType: 'POINTS',
      minPrice: '0',
      maxPrice: '500',
      inStockOnly: 'true'
    })).toEqual({
      currencyType: 'POINTS',
      minPrice: 0,
      maxPrice: 500,
      inStockOnly: true
    })

    expect(parseStorefrontFilters({
      currencyType: 'CRYPTO',
      minPrice: '-10',
      maxPrice: 'abc',
      inStockOnly: 'false'
    })).toEqual({
      currencyType: null,
      minPrice: null,
      maxPrice: null,
      inStockOnly: false
    })

    // 倒挂区间不透传给后端，避免刷新分享链接直接 400
    expect(parseStorefrontFilters({
      currencyType: 'CASH',
      minPrice: '100',
      maxPrice: '20'
    })).toEqual({
      currencyType: 'CASH',
      minPrice: null,
      maxPrice: null,
      inStockOnly: false
    })
  })

  it('validates price range drafts before submitting queries', () => {
    expect(validateStorefrontPriceRange('', '')).toEqual({ valid: true, minPrice: null, maxPrice: null })
    expect(validateStorefrontPriceRange('20', '100')).toEqual({ valid: true, minPrice: 20, maxPrice: 100 })
    expect(validateStorefrontPriceRange('0', '0')).toEqual({ valid: true, minPrice: 0, maxPrice: 0 })
    expect(validateStorefrontPriceRange('-5', '100')).toEqual({ valid: false, error: 'negative' })
    expect(validateStorefrontPriceRange('10', '-1')).toEqual({ valid: false, error: 'negative' })
    expect(validateStorefrontPriceRange('100', '50')).toEqual({ valid: false, error: 'inverted' })
    expect(validateStorefrontPriceRange('abc', '50')).toEqual({ valid: false, error: 'invalid' })
  })
})
