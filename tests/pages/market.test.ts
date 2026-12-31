/**
 * 店面浏览页。
 *
 * 这个文件从前断言的是"占位页不该显示编造的商品"——商城落地后那个前提已经不成立，
 * 现在断言的是真正的浏览行为：首屏骨架、卡片网格、空态、按分类筛选。
 *
 * 筛选条件落在 URL 上，所以"当前筛选"由 setMockRoute 注入、"改筛选"断言的是
 * router.replace 的目标查询串——页面本身不再持有这些状态。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import MarketPage from '../../app/pages/market/index.vue'
import type { ProductCategoryOption, StorefrontDiscovery, StorefrontProduct } from '../../app/features/commerce/model/storefront'

function product(overrides: Partial<StorefrontProduct> = {}): StorefrontProduct {
  return {
    id: '1',
    categoryId: '1',
    title: '亚克力立牌',
    subtitle: '限定款',
    description: null,
    coverUrl: null,
    videoUrl: null,
    imageUrls: [],
    attributes: [],
    originalPoints: null, originalAmount: null,
    skuCount: 1,
    listedAt: '2026-09-20T08:00:00Z',
    merchantId: '11',
    merchantName: '周边小铺', merchantAvatarUrl: null,
    minPriceAmount: '39.90',
    minPricePoints: null,
    soldOut: false,
    productDiscount: null,
    skus: [],
    ...overrides
  }
}

const storefront = await vi.hoisted(async () => {
  const { ref } = await import('vue')
  return {
    items: ref<StorefrontProduct[]>([]),
    categories: ref<ProductCategoryOption[]>([]),
    pending: ref(false),
    error: ref<unknown>(null),
    loadMoreError: ref<unknown>(null),
    loadingMore: ref(false),
    loaded: ref(true),
    hasMore: ref(false),
    isEmpty: ref(false),
    totalElements: ref(0),
    autoLoadExhausted: ref(false),
    loadMore: vi.fn(),
    continueAutoLoad: vi.fn(),
    refresh: vi.fn()
  }
})
vi.mock('../../app/composables/commerce/useStorefront', () => ({ useStorefront: () => storefront }))
const discovery = await vi.hoisted(async () => {
  const { ref } = await import('vue')
  return { data: ref<StorefrontDiscovery | null>({ arrivals: [], promotions: [], departments: [] }),
    error: ref<unknown>(null), pending: ref(false), refresh: vi.fn(async () => {}) }
})
vi.mock('../../app/composables/commerce/useStorefrontDiscovery', () => ({ useStorefrontDiscovery: () => discovery }))

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' },
  NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }, StorefrontDiscovery: true } }

function reset() {
  storefront.items.value = []
  storefront.categories.value = []
  storefront.pending.value = false
  storefront.error.value = null
  storefront.loadMoreError.value = null
  storefront.loaded.value = true
  storefront.isEmpty.value = false
  storefront.hasMore.value = false
  storefront.totalElements.value = 0
  storefront.loadingMore.value = false
  storefront.loadMore.mockReset()
  storefront.continueAutoLoad.mockReset()
  storefront.refresh.mockReset()
  discovery.data.value = { arrivals: [], promotions: [], departments: [] }
  discovery.error.value = null
  discovery.pending.value = false
  discovery.refresh.mockReset().mockResolvedValue(undefined)
}

describe('MarketPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    reset()
  })

  it('keeps an accessible page title without duplicating the global navigation', () => {
    const wrapper = mount(MarketPage, { global })
    expect(wrapper.get('h1').text()).toBe('周边商城')
    expect(wrapper.get('h1').classes()).toContain('sr-only')
    expect(wrapper.find('nav').exists()).toBe(false)
  })

  it('keeps home promotions out of search and category views without changing the catalogue', () => {
    storefront.items.value = [product()]
    discovery.data.value = { arrivals: [product()], promotions: [], departments: [] }
    const home = mount(MarketPage, { global })
    expect(home.find('storefront-discovery-stub').exists()).toBe(true)
    setMockRoute({ query: { category: '1' } })
    const category = mount(MarketPage, { global })
    expect(category.find('storefront-discovery-stub').exists()).toBe(false)
    expect(category.findAll('[data-testid="product-card"]')).toHaveLength(1)
  })

  it('reads the active filters off the URL rather than holding them itself', () => {
    setMockRoute({ query: { category: '1', sort: 'price_asc', keyword: '徽章' } })
    storefront.categories.value = [
      { id: '1', parentId: null, slug: 'physical', displayName: '实物商品', description: null }
    ]
    const wrapper = mount(MarketPage, { global })

    // 首屏加载由 useStorefront 内部的 useAsyncData 接管，页面只负责把条件读出来
    expect(wrapper.get('[data-testid="market-category-physical"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('[data-testid="market-sort-price"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('[data-testid="market-keyword-banner"]').text()).toContain('徽章')
  })

  it('ignores an unknown sort in the URL instead of asking the server for it', () => {
    setMockRoute({ query: { sort: 'cheapest-first' } })
    const wrapper = mount(MarketPage, { global })

    // 查询串是用户可以随手改的，落回默认排序比把垃圾值透传给接口好
    expect(wrapper.get('[data-testid="market-sort-latest"]').attributes('aria-pressed')).toBe('true')
  })

  it('shows card-shaped skeletons on the first load, not an empty grid', () => {
    storefront.pending.value = true
    storefront.loaded.value = false
    const wrapper = mount(MarketPage, { global })

    expect(wrapper.find('[data-testid="market-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="market-grid"]').exists()).toBe(false)
    // 骨架要与卡片同形，否则加载完成时整片网格会跳一下
    expect(wrapper.findAll('[data-testid="product-card-skeleton"]').length).toBeGreaterThan(0)
  })

  it('renders the skeleton during SSR, before onMounted has fetched anything', () => {
    // SSR 阶段 pending 还是 false（onMounted 未执行）。若用 pending 判骨架，
    // 首屏 HTML 会是一个空网格——实跑 dev 时抓到过这个问题，这条用例把它钉住。
    storefront.pending.value = false
    storefront.loaded.value = false
    const wrapper = mount(MarketPage, { global })

    expect(wrapper.find('[data-testid="market-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="market-grid"]').exists()).toBe(false)
  })

  it('replaces the skeleton with one retryable error and recovers without duplicate retries', async () => {
    storefront.loaded.value = false
    storefront.error.value = new Error('offline')
    let finish!: () => void
    storefront.refresh.mockImplementation(() => new Promise<void>((resolve) => {
      storefront.pending.value = true
      finish = () => {
        storefront.items.value = [product()]
        storefront.loaded.value = true
        storefront.pending.value = false
        storefront.error.value = null
        resolve()
      }
    }))
    const wrapper = mount(MarketPage, { global })
    expect(wrapper.find('[data-testid="market-skeleton"]').exists()).toBe(false)
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    const retry = wrapper.get('[data-testid="market-load-error"] md-filled-button')
    await retry.trigger('click')
    expect(retry.attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="market-skeleton"]').exists()).toBe(false)
    await retry.trigger('click')
    expect(storefront.refresh).toHaveBeenCalledOnce()
    finish()
    await flushPromises()
    expect(wrapper.find('[data-testid="market-load-error"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="product-card"]')).toHaveLength(1)
  })

  it('keeps existing products and stops automatic pagination when a later page fails', async () => {
    storefront.items.value = [product()]
    storefront.hasMore.value = true
    storefront.loadMoreError.value = new Error('next page offline')
    storefront.loadMore.mockRejectedValueOnce(new Error('still offline'))
    const wrapper = mount(MarketPage, { global })
    expect(wrapper.findAll('[data-testid="product-card"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="market-feed-sentinel"]').exists()).toBe(false)
    await wrapper.get('[data-testid="market-load-more-error"] md-text-button').trigger('click')
    await flushPromises()
    expect(storefront.loadMore).toHaveBeenCalledOnce()
    expect(wrapper.findAll('[data-testid="product-card"]')).toHaveLength(1)
  })

  it('combines hero and catalogue failures and retries them together while preserving the error layout', async () => {
    discovery.data.value = null
    discovery.error.value = new Error('hero offline')
    storefront.loaded.value = false
    storefront.error.value = new Error('catalogue offline')
    let finishHero!: () => void
    let finishCatalogue!: () => void
    discovery.refresh.mockImplementation(() => new Promise<void>((resolve) => {
      discovery.pending.value = true
      discovery.error.value = null
      finishHero = () => { discovery.data.value = { arrivals: [product()], promotions: [], departments: [] }; discovery.pending.value = false; resolve() }
    }))
    storefront.refresh.mockImplementation(() => new Promise<void>((resolve) => {
      storefront.pending.value = true
      storefront.error.value = null
      finishCatalogue = () => { storefront.items.value = [product()]; storefront.loaded.value = true; storefront.pending.value = false; resolve() }
    }))
    const wrapper = mount(MarketPage, { global })
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.find('storefront-discovery-stub').exists()).toBe(false)
    const retry = wrapper.get('[data-testid="market-load-error"] md-filled-button')
    await retry.trigger('click')
    await retry.trigger('click')
    expect(discovery.refresh).toHaveBeenCalledOnce()
    expect(storefront.refresh).toHaveBeenCalledOnce()
    expect(retry.attributes('disabled')).toBeDefined()
    finishHero()
    await flushPromises()
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.find('storefront-discovery-stub').exists()).toBe(false)
    finishCatalogue()
    await flushPromises()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="product-card"]')).toHaveLength(1)
  })

  it('keeps loaded products and retries only the failed hero from one compact page error', async () => {
    storefront.items.value = [product()]
    discovery.data.value = null
    discovery.error.value = new Error('hero offline')
    discovery.refresh.mockImplementation(async () => { discovery.error.value = null; discovery.data.value = { arrivals: [product()], promotions: [], departments: [] } })
    const wrapper = mount(MarketPage, { global })
    expect(wrapper.find('[data-testid="market-load-error"]').exists()).toBe(false)
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.findAll('[data-testid="product-card"]')).toHaveLength(1)
    await wrapper.get('[data-testid="market-partial-error"] md-text-button').trigger('click')
    await flushPromises()
    expect(discovery.refresh).toHaveBeenCalledOnce()
    expect(storefront.refresh).not.toHaveBeenCalled()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('keeps a successful hero visible when the catalogue fails', () => {
    discovery.data.value = { arrivals: [product()], promotions: [], departments: [] }
    storefront.loaded.value = false
    storefront.error.value = new Error('catalogue offline')
    const wrapper = mount(MarketPage, { global })
    expect(wrapper.find('storefront-discovery-stub').exists()).toBe(true)
    expect(wrapper.find('[data-testid="market-load-error"]').exists()).toBe(false)
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="market-skeleton"]').exists()).toBe(false)
  })

  it('waits for the other region and ignores a failed hidden hero on category pages', async () => {
    storefront.loaded.value = false
    storefront.error.value = new Error('catalogue offline')
    discovery.data.value = null
    discovery.pending.value = true
    const wrapper = mount(MarketPage, { global })
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.find('storefront-discovery-stub').exists()).toBe(true)
    setMockRoute({ query: { category: '1' } })
    const filtered = mount(MarketPage, { global })
    await filtered.get('[data-testid="market-load-error"] md-filled-button').trigger('click')
    await flushPromises()
    expect(discovery.refresh).not.toHaveBeenCalled()
    expect(storefront.refresh).toHaveBeenCalledOnce()
  })

  it('renders a product card per item once loaded', async () => {
    storefront.items.value = [product(), product({ id: '2', title: '徽章' })]
    const wrapper = mount(MarketPage, { global })
    await flushPromises()

    expect(wrapper.findAll('[data-testid="product-card"]')).toHaveLength(2)
    expect(wrapper.find('[data-testid="market-skeleton"]').exists()).toBe(false)
  })

  it('shows the empty state rather than a bare grid when nothing is on sale', () => {
    storefront.isEmpty.value = true
    const wrapper = mount(MarketPage, { global })

    expect(wrapper.get('[data-testid="empty-state"]').text()).toContain('还没有在售商品')
    expect(wrapper.find('[data-testid="market-grid"]').exists()).toBe(false)
  })

  it('offers an "all" chip alongside the root categories only', () => {
    storefront.categories.value = [
      { id: '1', parentId: null, slug: 'physical', displayName: '实物商品', description: null },
      { id: '2', parentId: null, slug: 'decoration', displayName: '站点装扮', description: null },
      // 二级分类不该挤进这一排，否则筛选器会变成第二个导航栏
      { id: '3', parentId: '1', slug: 'badge', displayName: '徽章', description: null }
    ]
    const wrapper = mount(MarketPage, { global })

    expect(wrapper.find('[data-testid="market-category-all"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="market-category-physical"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="market-category-badge"]').exists()).toBe(false)
  })

  it('switches category when a chip is picked', async () => {
    storefront.categories.value = [
      { id: '1', parentId: null, slug: 'physical', displayName: '实物商品', description: null }
    ]
    const wrapper = mount(MarketPage, { global })

    await wrapper.get('[data-testid="market-category-physical"]').trigger('click')
    expect(useRouter().replace).toHaveBeenCalledWith({ query: { category: '1' } })

    await wrapper.get('[data-testid="market-category-all"]').trigger('click')
    // 「全部」= 删掉这个参数，而不是写一个 category=null 进 URL
    expect(useRouter().replace).toHaveBeenLastCalledWith({ query: {} })
  })

  it('hides the category row entirely when categories fail to load', () => {
    // 分类只是筛选器，拿不到就不显示那一排，不该连累商品列表
    storefront.items.value = [product()]
    const wrapper = mount(MarketPage, { global })

    expect(wrapper.find('[data-testid="market-categories"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="market-grid"]').exists()).toBe(true)
  })

  it('appends skeletons inside the same grid while loading more', async () => {
    storefront.items.value = [product()]
    storefront.loadingMore.value = true
    const wrapper = mount(MarketPage, { global })
    await flushPromises()

    // 骨架必须与真实卡片在同一个网格容器里，否则续页时会出现一整片空缝
    const grid = wrapper.get('[data-testid="market-grid"]')
    expect(grid.findAll('[data-testid="product-card-skeleton"]').length).toBeGreaterThan(0)
  })

  it('shows the child-category row anchored to the selected root', async () => {
    storefront.categories.value = [
      { id: '1', parentId: null, slug: 'physical', displayName: '实物商品', description: null },
      { id: '2', parentId: '1', slug: 'badge', displayName: '徽章', description: null },
      { id: '10', parentId: null, slug: 'decor', displayName: '站点装扮', description: null }
    ]
    setMockRoute({ query: { category: '1' } })
    const wrapper = mount(MarketPage, { global })

    const row = wrapper.get('[data-testid="market-subcategories"]')
    // 第一个是该根下的「全部」（点它即选中根本身），后面才是各子分类
    expect(row.get('[data-testid="market-subcategory-all"]').attributes('selected')).toBe('true')
    expect(row.find('[data-testid="market-subcategory-badge"]').exists()).toBe(true)

    await row.get('[data-testid="market-subcategory-badge"]').trigger('click')
    expect(useRouter().replace).toHaveBeenCalledWith({ query: { category: '2' } })
  })

  it('keeps the child row when the selected category is itself a child', () => {
    storefront.categories.value = [
      { id: '1', parentId: null, slug: 'physical', displayName: '实物商品', description: null },
      { id: '2', parentId: '1', slug: 'badge', displayName: '徽章', description: null }
    ]
    setMockRoute({ query: { category: '2' } })
    const wrapper = mount(MarketPage, { global })

    // 选中子分类后子行锚在它的父分类上，而不是消失——否则回不到「该根下全部」
    const row = wrapper.get('[data-testid="market-subcategories"]')
    expect(row.get('[data-testid="market-subcategory-badge"]').attributes('selected')).toBe('true')
    // 根行对应的根分类 chip 保持高亮，用户才知道自己在哪个大类下
    expect(wrapper.get('[data-testid="market-category-physical"]').attributes('aria-pressed')).toBe('true')
  })

  it('hides the child row for the "all" view and for childless roots', () => {
    storefront.categories.value = [
      { id: '1', parentId: null, slug: 'physical', displayName: '实物商品', description: null },
      { id: '2', parentId: '1', slug: 'badge', displayName: '徽章', description: null },
      { id: '10', parentId: null, slug: 'decor', displayName: '站点装扮', description: null }
    ]
    const allView = mount(MarketPage, { global })
    expect(allView.find('[data-testid="market-subcategories"]').exists()).toBe(false)

    setMockRoute({ query: { category: '10' } })
    const childless = mount(MarketPage, { global })
    expect(childless.find('[data-testid="market-subcategories"]').exists()).toBe(false)
  })

  it('cycles the price sort asc → desc on repeated clicks', async () => {
    const wrapper = mount(MarketPage, { global })

    await wrapper.get('[data-testid="market-sort-price"]').trigger('click')
    expect(useRouter().replace).toHaveBeenCalledWith({ query: { sort: 'price_asc' } })

    setMockRoute({ query: { sort: 'price_asc' } })
    const asc = mount(MarketPage, { global })
    await asc.get('[data-testid="market-sort-price"]').trigger('click')
    expect(useRouter().replace).toHaveBeenLastCalledWith({ query: { sort: 'price_desc' } })
  })

  it('shows the sort direction arrow on the price chip', () => {
    // 方向箭头直接画在 chip 文案上，用户不用猜现在是升是降
    setMockRoute({ query: { sort: 'price_asc' } })
    const asc = mount(MarketPage, { global })
    expect(asc.get('[data-testid="market-sort-price"]').text()).toContain('↑')

    setMockRoute({ query: { sort: 'price_desc' } })
    const desc = mount(MarketPage, { global })
    expect(desc.get('[data-testid="market-sort-price"]').text()).toContain('↓')
  })

  it('returns to the default sort by dropping the parameter, not by writing latest', async () => {
    setMockRoute({ query: { sort: 'price_desc', category: '7' } })
    const wrapper = mount(MarketPage, { global })

    await wrapper.get('[data-testid="market-sort-latest"]').trigger('click')
    // 默认值不写进 URL，链接才不会越分享越长；分类原样保留
    expect(useRouter().replace).toHaveBeenCalledWith({ query: { category: '7' } })
  })

  it('exposes sales_desc and rating_desc sorts, syncs URL query, and marks only the active sort pressed', async () => {
    storefront.items.value = [product()]
    discovery.data.value = { arrivals: [product()], promotions: [], departments: [] }
    setMockRoute({ query: { category: '7', keyword: '徽章' } })
    const wrapper = mount(MarketPage, { global })

    await wrapper.get('[data-testid="market-sort-sales"]').trigger('click')
    expect(useRouter().replace).toHaveBeenCalledWith({
      query: { category: '7', keyword: '徽章', sort: 'sales_desc' }
    })

    await wrapper.get('[data-testid="market-sort-rating"]').trigger('click')
    expect(useRouter().replace).toHaveBeenLastCalledWith({
      query: { category: '7', keyword: '徽章', sort: 'rating_desc' }
    })

    setMockRoute({ query: { sort: 'sales_desc' } })
    const salesView = mount(MarketPage, { global })
    expect(salesView.find('storefront-discovery-stub').exists()).toBe(false)
    expect(salesView.get('[data-testid="market-sort-sales"]').attributes('aria-pressed')).toBe('true')
    expect(salesView.get('[data-testid="market-sort-rating"]').attributes('aria-pressed')).toBe('false')
    expect(salesView.get('[data-testid="market-sort-latest"]').attributes('aria-pressed')).toBe('false')
    expect(salesView.get('[data-testid="market-sort-price"]').attributes('aria-pressed')).toBe('false')
    expect(salesView.get('[data-testid="market-sort-price"]').text()).toBe('价格')

    setMockRoute({ query: { sort: 'rating_desc' } })
    const ratingView = mount(MarketPage, { global })
    expect(ratingView.find('storefront-discovery-stub').exists()).toBe(false)
    expect(ratingView.get('[data-testid="market-sort-rating"]').attributes('aria-pressed')).toBe('true')
    expect(ratingView.get('[data-testid="market-sort-sales"]').attributes('aria-pressed')).toBe('false')
    expect(ratingView.get('[data-testid="market-sort-latest"]').attributes('aria-pressed')).toBe('false')
    expect(ratingView.get('[data-testid="market-sort-price"]').attributes('aria-pressed')).toBe('false')
  })

  it('has no search box of its own — the topbar owns that entry point', () => {
    const wrapper = mount(MarketPage, { global })

    // 一个站两个搜索框，用户得先猜哪个搜的是什么
    expect(wrapper.find('[data-testid="market-search-input"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="market-keyword-banner"]').exists()).toBe(false)
  })

  it('explains the filtered view and offers a way out of it', async () => {
    setMockRoute({ query: { keyword: '徽章', sort: 'price_asc' } })
    const wrapper = mount(MarketPage, { global })

    expect(wrapper.get('[data-testid="market-keyword-banner"]').text()).toContain('徽章')

    await wrapper.get('[data-testid="market-keyword-clear"]').trigger('click')
    // 清关键词不该把排序一起清掉
    expect(useRouter().replace).toHaveBeenCalledWith({ query: { sort: 'price_asc' } })
  })

  it('names the keyword in the empty state so a fruitless search is not mistaken for an empty shop', () => {
    setMockRoute({ query: { keyword: '不存在的东西' } })
    storefront.isEmpty.value = true
    const wrapper = mount(MarketPage, { global })

    expect(wrapper.get('[data-testid="empty-state"]').text()).toContain('不存在的东西')
  })

  it('shows the result count only after the first load settles', () => {
    storefront.loaded.value = false
    const pending = mount(MarketPage, { global })
    expect(pending.find('[data-testid="market-result-count"]').exists()).toBe(false)

    storefront.loaded.value = true
    storefront.totalElements.value = 42
    const settled = mount(MarketPage, { global })
    expect(settled.get('[data-testid="market-result-count"]').text()).toBe('共 42 件')
  })

  it('places the browse heading above the sticky filter bar and keeps categories on the same row as price sort', () => {
    storefront.categories.value = [
      { id: '1', parentId: null, slug: 'physical', displayName: '实物商品', description: null },
      { id: '2', parentId: '1', slug: 'badge', displayName: '徽章', description: null }
    ]
    storefront.totalElements.value = 43
    setMockRoute({ query: { category: '1' } })
    const wrapper = mount(MarketPage, { global })

    const shelfHeader = wrapper.get('[data-testid="market-shelf-header"]')
    const filterBar = wrapper.get('[data-testid="market-filter-bar"]')
    expect(shelfHeader.get('h2').text()).toBe('逛逛好物')
    expect(shelfHeader.get('[data-testid="market-result-count"]').text()).toBe('共 43 件')
    expect(shelfHeader.element.compareDocumentPosition(filterBar.element) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0)

    const primaryRow = filterBar.get('.storefront-filter-bar__row')
    expect(primaryRow.find('[data-testid="market-categories"]').exists()).toBe(true)
    expect(primaryRow.find('[data-testid="market-sort-price"]').exists()).toBe(true)
    expect(filterBar.find('[data-testid="market-subcategories"]').exists()).toBe(true)
  })

  it('restores currency, price range, and in-stock filters from URL and hides discovery', () => {
    storefront.items.value = [product()]
    discovery.data.value = { arrivals: [product()], promotions: [], departments: [] }
    setMockRoute({ query: { currencyType: 'POINTS', minPrice: '10', maxPrice: '500', inStockOnly: 'true' } })
    const wrapper = mount(MarketPage, { global })

    expect(wrapper.find('storefront-discovery-stub').exists()).toBe(false)
    expect(wrapper.get('[data-testid="market-filter-currency-points"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('[data-testid="market-filter-currency-cash"]').attributes('aria-pressed')).toBe('false')
    expect(wrapper.get('[data-testid="market-filter-in-stock"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('[data-testid="market-filter-price-unit"]').text()).toBe('积分')
    expect((wrapper.get('[data-testid="market-filter-min-price"]').element as HTMLInputElement).value).toBe('10')
    expect((wrapper.get('[data-testid="market-filter-max-price"]').element as HTMLInputElement).value).toBe('500')
    expect(wrapper.find('[data-testid="market-filter-clear"]').exists()).toBe(true)
  })

  it('updates URL query when selecting currency chips and toggling in-stock while preserving existing params', async () => {
    setMockRoute({ query: { category: '1', sort: 'price_asc', keyword: '徽章' } })
    const wrapper = mount(MarketPage, { global })

    expect(wrapper.get('[data-testid="market-filter-price-unit"]').text()).toBe('¥')
    expect(wrapper.find('[data-testid="market-filter-clear"]').exists()).toBe(false)

    await wrapper.get('[data-testid="market-filter-currency-points"]').trigger('click')
    expect(useRouter().replace).toHaveBeenCalledWith({
      query: { category: '1', sort: 'price_asc', keyword: '徽章', currencyType: 'POINTS' }
    })

    await wrapper.get('[data-testid="market-filter-in-stock"]').trigger('click')
    expect(useRouter().replace).toHaveBeenLastCalledWith({
      query: { category: '1', sort: 'price_asc', keyword: '徽章', inStockOnly: 'true' }
    })
  })

  it('submits valid price bounds and blocks negative or inverted bounds with inline validation', async () => {
    setMockRoute({ query: { currencyType: 'CASH', category: '2' } })
    const wrapper = mount(MarketPage, { global })

    await wrapper.get('[data-testid="market-filter-min-price"]').setValue('-5')
    await wrapper.get('[data-testid="market-filter-price-form"]').trigger('submit')
    expect(wrapper.get('[data-testid="market-filter-price-error"]').text()).toContain('不能为负数')
    expect(useRouter().replace).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="market-filter-min-price"]').setValue('100')
    await wrapper.get('[data-testid="market-filter-max-price"]').setValue('20')
    await wrapper.get('[data-testid="market-filter-price-form"]').trigger('submit')
    expect(wrapper.get('[data-testid="market-filter-price-error"]').text()).toContain('最低价不能高于最高价')
    expect(useRouter().replace).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="market-filter-min-price"]').setValue('20')
    await wrapper.get('[data-testid="market-filter-max-price"]').setValue('100')
    await wrapper.get('[data-testid="market-filter-price-form"]').trigger('submit')
    expect(wrapper.find('[data-testid="market-filter-price-error"]').exists()).toBe(false)
    expect(useRouter().replace).toHaveBeenCalledWith({
      query: { currencyType: 'CASH', category: '2', minPrice: '20', maxPrice: '100' }
    })
  })

  it('clears currency, price range, and in-stock filters while keeping category, sort, and keyword', async () => {
    setMockRoute({
      query: {
        category: '1',
        sort: 'price_asc',
        keyword: '立牌',
        currencyType: 'POINTS',
        minPrice: '50',
        maxPrice: '500',
        inStockOnly: 'true'
      }
    })
    const wrapper = mount(MarketPage, { global })

    await wrapper.get('[data-testid="market-filter-clear"]').trigger('click')
    expect(useRouter().replace).toHaveBeenCalledWith({
      query: { category: '1', sort: 'price_asc', keyword: '立牌' }
    })
  })

  it('shows a filter-specific empty message when secondary filters yield no products', () => {
    setMockRoute({ query: { currencyType: 'POINTS', maxPrice: '10', inStockOnly: 'true' } })
    storefront.isEmpty.value = true
    const wrapper = mount(MarketPage, { global })

    expect(wrapper.get('[data-testid="empty-state"]').text()).toContain('没有符合当前筛选条件的商品')
  })
})
