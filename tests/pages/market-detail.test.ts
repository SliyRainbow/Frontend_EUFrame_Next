/**
 * 商品详情页。
 *
 * 验证规格、商品合计、库存数量限制及购物车和结算的数据传递。
 * 未登录购买进入认证流程；售罄商品禁用购买，仍允许收藏。
 *
 * mock 用真实的 ref/computed 而不是普通对象：页面会 watch selectedSkuId 来重置数量，
 * 普通对象没有响应式，watch 永远不触发，换规格重置这条行为就测不到。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { computed, defineComponent, ref } from 'vue'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import MarketDetailPage from '../../app/pages/market/[id].vue'
import type { StorefrontProduct } from '../../app/features/commerce/model/storefront'
import type { ProductSku } from '../../app/features/commerce/model/product'

function sku(overrides: Partial<ProductSku> = {}): ProductSku {
  return {
    regularPriceAmount: '30.00', regularPricePoints: null, id: 's1',
    skuCode: null,
    displayName: '默认',
    imageUrl: null,
    priceAmount: '30.00',
    pricePoints: null,
    originalAmount: null,
    stockQuantity: 7,
    position: 0,
    active: true,
    acceptsMoney: true,
    acceptsPoints: false,
    ...overrides
  }
}

function product(overrides: Partial<StorefrontProduct> = {}): StorefrontProduct {
  return {
    id: '100',
    categoryId: '12',
    title: '背景小马语录笔记本',
    subtitle: '32 页横线本',
    description: '封面烫金，内页 80g 米黄道林纸。',
    coverUrl: 'https://cdn.example.com/cover.png',
    videoUrl: null,
    imageUrls: [],
    attributes: [],
    originalPoints: null, originalAmount: null,
    skuCount: 1,
    listedAt: '2026-09-20T08:00:00Z',
    merchantId: '1',
    merchantName: 'EUFrame 官方小店', merchantAvatarUrl: null,
    minPriceAmount: '30.00',
    minPricePoints: null,
    soldOut: false,
    productDiscount: null,
    skus: [sku(), sku({ id: 's2', displayName: '烫金款', priceAmount: '35.00', stockQuantity: 2 })],
    ...overrides
  }
}

const detail = {
  product: ref<StorefrontProduct | null>(null),
  pending: ref(false),
  failed: ref(false),
  selectedSkuId: ref<string | null>('s1'),
  fetchProduct: vi.fn(),
  selectSku(id: string) { detail.selectedSkuId.value = id }
}
const detailApi = {
  ...detail,
  selectedSku: computed(() =>
    detail.product.value?.skus.find(s => s.id === detail.selectedSkuId.value) ?? null)
}
vi.mock('../../app/composables/commerce/useStorefrontProduct', () => ({
  useStorefrontProduct: () => detailApi
}))

// 与上面的 detail 同理：模块级对象 + 惰性执行的 vi.mock 工厂，ref 在工厂执行时可用。
// 注意工厂里不能「直接返回模块级对象本身」（() => cartApi）——那会在被 mock 模块
// 首次 import 时就求值，此时模块体还没跑完，必炸 TDZ；包一层闭包让求值发生在调用时。
const authState = { isAuthenticated: ref(true), sessionKey: ref('buyer') }
vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => authState
}))
const openAuthDialog = vi.fn()
vi.mock('../../app/composables/auth/useAuthDialog', () => ({
  useAuthDialog: () => ({ openAuthDialog })
}))
const feedback = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))
const cartApi = { addCartItem: vi.fn() }
vi.mock('../../app/features/commerce/api/cart', () => ({
  addCartItem: (input: unknown, options: unknown) => cartApi.addCartItem(input, options)
}))

// 详情页进来会问一次「这件商品我收藏了吗」；默认答没有，测收藏的用例自己改。
const favoriteApi = {
  fetchFavoritedProductIds: vi.fn(async (_ids: string[], _options: unknown) => [] as string[]),
  favoriteProduct: vi.fn(async (_id: string, _options: unknown) => true),
  unfavoriteProduct: vi.fn(async (_id: string, _options: unknown) => false)
}
vi.mock('../../app/features/commerce/api/productFavorite', () => ({
  fetchFavoritedProductIds: (ids: string[], options: unknown) =>
    favoriteApi.fetchFavoritedProductIds(ids, options),
  favoriteProduct: (id: string, options: unknown) => favoriteApi.favoriteProduct(id, options),
  unfavoriteProduct: (id: string, options: unknown) => favoriteApi.unfavoriteProduct(id, options)
}))

// 评价区：默认"还没有人评价"，测评价的用例自己改
const evaluationApi = vi.hoisted(() => ({
  fetchEvaluationSummary: vi.fn(),
  fetchProductEvaluations: vi.fn()
}))
vi.mock('../../app/features/commerce/api/productEvaluation', () => evaluationApi)
const shopApi = vi.hoisted(() => ({ fetchShopOffers: vi.fn() }))
vi.mock('../../app/features/commerce/api/storefront', async importOriginal => ({
  ...(await importOriginal<typeof import('../../app/features/commerce/api/storefront')>()), ...shopApi
}))

const EMPTY_SUMMARY = {
  total: 0, averageScore: null, positive: 0, neutral: 0, negative: 0, withImages: 0, systemDefaults: 0,
  countByScore: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
}
const EMPTY_PAGE = { content: [], totalElements: 0, totalPages: 0, number: 1, size: 10 }

// 确认订单弹窗自己的行为在 checkout-dialog.test.ts 里测；这里只看页面交给它的来源
const CheckoutDialogStub = defineComponent({
  name: 'CheckoutDialog',
  props: { source: { type: Object, default: null } },
  template: '<div data-testid="checkout-dialog-stub" />'
})

const global = {
  stubs: {
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    CheckoutDialog: CheckoutDialogStub,
    Teleport: true
  }
}

describe('MarketDetailPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    setMockRoute({ params: { id: '100' } })
    detail.product.value = product()
    detail.selectedSkuId.value = 's1'
    detail.fetchProduct.mockClear()
    authState.isAuthenticated.value = true
    openAuthDialog.mockClear()
    cartApi.addCartItem.mockReset()
    favoriteApi.fetchFavoritedProductIds.mockReset()
    favoriteApi.fetchFavoritedProductIds.mockResolvedValue([])
    favoriteApi.favoriteProduct.mockReset()
    favoriteApi.favoriteProduct.mockResolvedValue(true)
    favoriteApi.unfavoriteProduct.mockReset()
    favoriteApi.unfavoriteProduct.mockResolvedValue(false)
    for (const spy of Object.values(feedback)) spy.mockClear()
    evaluationApi.fetchEvaluationSummary.mockReset().mockResolvedValue(EMPTY_SUMMARY)
    evaluationApi.fetchProductEvaluations.mockReset().mockResolvedValue(EMPTY_PAGE)
    shopApi.fetchShopOffers.mockReset().mockResolvedValue({ shipping: { feeAmount: '0', feePoints: 0, freeOverAmount: null, freeOverPoints: null }, spendDiscount: null })
  })

  it('renders the purchase panel: price band, skus, quantity stepper and live buy actions', async () => {
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="market-detail-title"]').text()).toBe('背景小马语录笔记本')
    // 价格是大号主色文字（不再有底带色块）
    expect(wrapper.get('[data-testid="market-detail-price"]').text()).toContain('¥30.00')
    // 规格 chips 两条都在
    expect(wrapper.find('[data-testid="market-detail-sku-s1"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="market-detail-sku-s2"]').exists()).toBe(true)
    // 有货时购买按钮是可点的真实操作
    expect(wrapper.get('[data-testid="market-detail-add-cart"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="market-detail-buy"]').attributes('disabled')).toBeUndefined()
    // 数量默认 1，减号在边界上禁用
    expect(wrapper.get('[data-testid="market-detail-quantity"]').text()).toBe('1')
    expect(wrapper.get('[data-testid="market-detail-quantity-minus"]').attributes('disabled')).toBeDefined()
  })

  it('shows a running flash sale with the regular price struck, and the offers of this shop', async () => {
    detail.product.value = product({
      productDiscount: { name: null, rate: '0.80', endsAt: '2099-01-01T00:00:00Z' },
      skus: [sku({ priceAmount: '24.00', originalAmount: '30.00' })]
    })
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="market-detail-price"]').text()).toContain('¥24.00')
    expect(wrapper.get('[data-testid="market-detail-original-price"] .sr-only').text()).toBe('¥30.00')
    expect(wrapper.get('[data-testid="product-discount-summary"]').text()).toContain('限时 8 折')
    expect(shopApi.fetchShopOffers).toHaveBeenCalledWith('1', expect.objectContaining({ signal: expect.any(AbortSignal) }))
    expect(wrapper.get('[data-testid="shop-offers-shipping"]').text()).toContain('包邮')
  })

  it('adds the selected sku to the cart with the chosen quantity', async () => {
    cartApi.addCartItem.mockResolvedValue({})
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="market-detail-quantity-plus"]').trigger('click')
    await wrapper.get('[data-testid="market-detail-add-cart"]').trigger('click')
    await flushPromises()

    expect(cartApi.addCartItem).toHaveBeenCalledWith(
      { skuId: 's1', quantity: 2 },
      { apiBase: 'http://localhost:8080', signal: expect.any(AbortSignal) }
    )
    expect(feedback.success).toHaveBeenCalledOnce()
  })

  it('sends guests to login instead of calling the cart api', async () => {
    authState.isAuthenticated.value = false
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="market-detail-add-cart"]').trigger('click')

    expect(openAuthDialog).toHaveBeenCalledWith('login')
    expect(cartApi.addCartItem).not.toHaveBeenCalled()
  })

  it('buys now by opening the order confirmation on this page with the chosen variant and quantity', async () => {
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()
    expect(wrapper.findComponent(CheckoutDialogStub).exists()).toBe(false)

    await wrapper.get('[data-testid="market-detail-quantity-plus"]').trigger('click')
    await wrapper.get('[data-testid="market-detail-buy"]').trigger('click')
    await flushPromises()

    // 弹窗拿到的就是本页已有的商品数据，不再为预览重取一遍
    const dialog = wrapper.findComponent(CheckoutDialogStub)
    expect(dialog.exists()).toBe(true)
    expect(dialog.props('source')).toMatchObject({ kind: 'direct', skuId: 's1', quantity: 2, product: { id: '100' } })

    dialog.vm.$emit('close')
    await flushPromises()
    // 关闭后保持挂载以保留 ModalDialog 退场过渡
    expect(wrapper.findComponent(CheckoutDialogStub).exists()).toBe(true)
    expect(wrapper.findComponent(CheckoutDialogStub).props('source')).toBeNull()

    // 再次点击立即购买应立即复用已挂载弹窗重新打开
    await wrapper.get('[data-testid="market-detail-buy"]').trigger('click')
    await flushPromises()
    expect(wrapper.findComponent(CheckoutDialogStub).props('source')).toMatchObject({
      kind: 'direct',
      skuId: 's1',
      quantity: 2,
      product: { id: '100' }
    })
  })

  it('sends a visitor to log in instead of opening the order confirmation', async () => {
    authState.isAuthenticated.value = false
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="market-detail-buy"]').trigger('click')

    expect(openAuthDialog).toHaveBeenCalledWith('login')
    expect(wrapper.findComponent(CheckoutDialogStub).exists()).toBe(false)
  })

  it('disables both buy actions when the product is sold out', async () => {
    detail.product.value = product({ soldOut: true })
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="market-detail-add-cart"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="market-detail-buy"]').attributes('disabled')).toBeDefined()
  })

  it('steps quantity within the selected sku stock and resets on sku change', async () => {
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    const plus = wrapper.get('[data-testid="market-detail-quantity-plus"]')
    await plus.trigger('click')
    await plus.trigger('click')
    expect(wrapper.get('[data-testid="market-detail-quantity"]').text()).toBe('3')
    expect(wrapper.get('[data-testid="market-detail-price"]').attributes('aria-label')).toContain('3 件商品合计 ¥90.00')
    expect(wrapper.find('[data-testid="market-detail-subtotal"]').exists()).toBe(false)

    // 换到库存只有 2 的规格：数量回 1，且最多加到 2
    await wrapper.get('[data-testid="market-detail-sku-s2"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="market-detail-quantity"]').text()).toBe('1')
    // 价格跟随规格变化：烫金款是 ¥35
    expect(wrapper.get('[data-testid="market-detail-price"]').text()).toContain('35.00')
    expect(wrapper.get('[data-testid="market-detail-sku-s2"]').text()).toContain('35.00')
    expect(wrapper.get('[data-testid="market-detail-sku-s2"]').attributes('aria-pressed')).toBe('true')
    await plus.trigger('click')
    await plus.trigger('click')
    expect(wrapper.get('[data-testid="market-detail-quantity"]').text()).toBe('2')
    // 合计跟着数量走：¥35 × 2 = ¥70
    expect(wrapper.get('[data-testid="market-detail-price"]').attributes('aria-label')).toContain('2 件商品合计 ¥70.00')
    expect(plus.attributes('disabled')).toBeDefined()
  })

  it('stays on the skeleton while the product has not loaded', async () => {
    detail.product.value = null
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="market-detail-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="market-detail-page"] article').exists()).toBe(false)
  })

  it('updates the main and original totals exactly without accumulating rounded prices', async () => {
    detail.product.value = product({ skus: [sku({ priceAmount: '0.10', originalAmount: '0.20' })] })
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()
    await wrapper.get('[data-testid="market-detail-quantity-plus"]').trigger('click')
    await wrapper.get('[data-testid="market-detail-quantity-plus"]').trigger('click')
    const price = wrapper.get('[data-testid="market-detail-price"]')
    expect(price.find('.sr-only').text()).toBe('¥0.30')
    expect(wrapper.get('[data-testid="market-detail-original-price"] .sr-only').text()).toBe('¥0.60')
    expect(price.attributes('aria-label')).toContain('3 件商品合计 ¥0.30')
    await wrapper.get('[data-testid="market-detail-quantity-minus"]').trigger('click')
    expect(price.find('.sr-only').text()).toBe('¥0.20')
    expect(wrapper.get('[data-testid="market-detail-original-price"] .sr-only').text()).toBe('¥0.40')
  })

  it('renders the image grid selector when any sku has an image', async () => {
    detail.product.value = product({
      skus: [
        sku({ id: 's1', imageUrl: 'https://cdn.example.com/a.png' }),
        sku({ id: 's2', displayName: '烫金款', imageUrl: 'https://cdn.example.com/b.png', stockQuantity: 2 }),
        sku({ id: 's3', displayName: '售罄款', imageUrl: null, stockQuantity: 0 })
      ]
    })
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    // 图片网格替代纯文本 chip；单规格 testid 不变，兼容既有行为
    expect(wrapper.find('[data-testid="market-detail-sku-grid"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="market-detail-skus"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="market-detail-sku-s1"]').exists()).toBe(true)
    // 无图规格在网格里是纯文字块，不是破图；无货规格不可点
    expect(wrapper.get('[data-testid="market-detail-sku-s3"]').text()).toContain('售罄款')
    expect(wrapper.get('[data-testid="market-detail-sku-s3"]').attributes('disabled')).toBeDefined()
    // 选中规格带勾选角标
    expect(wrapper.get('[data-testid="market-detail-sku-s1"]').find('[data-testid="market-detail-sku-check"]').exists()).toBe(true)
  })

  it('keeps the chip selector when no sku has an image', async () => {
    // 默认夹具全部 imageUrl = null：不为无图商品造一排空占位
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="market-detail-skus"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="market-detail-sku-grid"]').exists()).toBe(false)
  })

  it('switches the sku selector between image grid and compact list', async () => {
    detail.product.value = product({
      skus: [
        sku({ id: 's1', imageUrl: 'https://cdn.example.com/a.png' }),
        sku({ id: 's2', displayName: '烫金款', imageUrl: 'https://cdn.example.com/b.png', stockQuantity: 2 })
      ]
    })
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    // 默认图片网格；切到列表后同一组规格回到横向 chip 排，选择行为不变
    expect(wrapper.find('[data-testid="market-detail-sku-grid"]').exists()).toBe(true)
    await wrapper.get('[data-testid="market-detail-sku-view-list"]').trigger('click')
    expect(wrapper.find('[data-testid="market-detail-sku-grid"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="market-detail-skus"]').exists()).toBe(true)

    await wrapper.get('[data-testid="market-detail-sku-s2"]').trigger('click')
    await flushPromises()
    expect(detail.selectedSkuId.value).toBe('s2')

    // 切回网格
    await wrapper.get('[data-testid="market-detail-sku-view-grid"]').trigger('click')
    expect(wrapper.find('[data-testid="market-detail-sku-grid"]').exists()).toBe(true)
  })

  it('links the main image to the selected sku image, falling back to the cover', async () => {
    detail.product.value = product({
      coverUrl: 'https://cdn.example.com/cover.png',
      skus: [
        sku({ id: 's1', imageUrl: null }),
        sku({ id: 's2', displayName: '烫金款', imageUrl: 'https://cdn.example.com/gold.png', stockQuantity: 2 })
      ]
    })
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    // 选中的 s1 没图：主图保持商品封面
    expect(wrapper.get('[data-testid="market-detail-cover"]').attributes('src')).toBe('https://cdn.example.com/cover.png')

    await wrapper.get('[data-testid="market-detail-sku-s2"]').trigger('click')
    // 选中带图规格：主图联动切换成规格图（淘宝式）
    expect(wrapper.get('[data-testid="market-detail-cover"]').attributes('src')).toBe('https://cdn.example.com/gold.png')
  })

  // ------------------------------------------------------------------
  // 图册与参数
  // ------------------------------------------------------------------

  it('shows the gallery strip only when there is more than one image', async () => {
    detail.product.value = product({ imageUrls: ['https://cdn.example.com/a.png'] })
    let wrapper = mount(MarketDetailPage, { global })
    await flushPromises()
    // 一张图配一条只有一个格子的缩略图条是纯噪音
    expect(wrapper.find('[data-testid="market-detail-gallery"]').exists()).toBe(false)

    detail.product.value = product({
      imageUrls: ['https://cdn.example.com/a.png', 'https://cdn.example.com/b.png']
    })
    wrapper = mount(MarketDetailPage, { global })
    await flushPromises()
    expect(wrapper.findAll('[data-testid^="market-detail-gallery-"]')).toHaveLength(2)
  })

  it('opens on the first gallery image rather than the cover when both exist', async () => {
    detail.product.value = product({
      coverUrl: 'https://cdn.example.com/cover.png',
      imageUrls: ['https://cdn.example.com/a.png', 'https://cdn.example.com/b.png'],
      skus: [sku({ id: 's1', imageUrl: null })]
    })
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="market-detail-cover"]').attributes('src'))
      .toBe('https://cdn.example.com/a.png')
  })

  it('lets a thumbnail override the sku image, and a later sku change take it back', async () => {
    detail.product.value = product({
      imageUrls: ['https://cdn.example.com/a.png', 'https://cdn.example.com/b.png'],
      skus: [
        sku({ id: 's1', imageUrl: null }),
        sku({ id: 's2', displayName: '烫金款', imageUrl: 'https://cdn.example.com/gold.png', stockQuantity: 2 })
      ]
    })
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="market-detail-gallery-1"]').trigger('click')
    expect(wrapper.get('[data-testid="market-detail-cover"]').attributes('src'))
      .toBe('https://cdn.example.com/b.png')

    // 「后一次操作说了算」：点完缩略图再换规格，主图回到规格图
    await wrapper.get('[data-testid="market-detail-sku-s2"]').trigger('click')
    expect(wrapper.get('[data-testid="market-detail-cover"]').attributes('src'))
      .toBe('https://cdn.example.com/gold.png')
  })

  it('marks the thumbnail the main image is currently showing', async () => {
    detail.product.value = product({
      imageUrls: ['https://cdn.example.com/a.png', 'https://cdn.example.com/b.png'],
      skus: [
        sku({ id: 's1', imageUrl: null }),
        sku({ id: 's2', displayName: '烫金款', imageUrl: 'https://cdn.example.com/gold.png', stockQuantity: 2 })
      ]
    })
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()
    const current = () => wrapper.findAll('[data-testid^="market-detail-gallery-"]')
      .map(tile => tile.attributes('aria-current') === 'true')

    // 没选规格图时主图落在图册首张上，那一张就该是高亮的
    expect(current()).toEqual([true, false])

    await wrapper.get('[data-testid="market-detail-gallery-1"]').trigger('click')
    expect(current()).toEqual([false, true])

    // 规格图不在图册里，主图不来自图册，一个都不高亮才是实情
    await wrapper.get('[data-testid="market-detail-sku-s2"]').trigger('click')
    expect(current()).toEqual([false, false])
  })

  it('preserves failed gallery positions and lets the buyer retry the selected image', async () => {
    detail.product.value = product({
      coverUrl: null,
      imageUrls: [
        'https://cdn.example.com/a.png',
        'https://cdn.example.com/broken.png',
        'https://cdn.example.com/c.png'
      ],
      skus: [sku({ id: 's1', imageUrl: null })]
    })
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="market-detail-gallery-1"]').find('img').trigger('error')

    const remaining = wrapper.findAll('[data-testid^="market-detail-gallery-"]')
    expect(remaining).toHaveLength(3)
    expect(remaining[1]!.find('img').exists()).toBe(false)
    expect(remaining[2]!.find('img').attributes('src')).toBe('https://cdn.example.com/c.png')
    await remaining[1]!.trigger('click')
    await wrapper.get('[data-testid="market-detail-image-retry"]').trigger('click')
    expect(wrapper.get('[data-testid="market-detail-cover"]').attributes('src')).toBe('https://cdn.example.com/broken.png')
  })

  it('falls back to the cover when the product carries no gallery', async () => {
    detail.product.value = product({
      coverUrl: 'https://cdn.example.com/cover.png',
      imageUrls: [],
      skus: [sku({ id: 's1', imageUrl: null })]
    })
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="market-detail-cover"]').attributes('src'))
      .toBe('https://cdn.example.com/cover.png')
    expect(wrapper.find('[data-testid="market-detail-gallery"]').exists()).toBe(false)
  })

  it('renders the spec table in the merchant-given order, and omits it when empty', async () => {
    detail.product.value = product({ attributes: [] })
    let wrapper = mount(MarketDetailPage, { global })
    await flushPromises()
    expect(wrapper.find('[data-testid="market-detail-attributes"]').exists()).toBe(false)

    detail.product.value = product({
      attributes: [
        { name: '材质', value: '亚克力' },
        { name: '尺寸', value: '3.5-11.5cm' }
      ]
    })
    wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    const table = wrapper.get('[data-testid="market-detail-attributes"]')
    // 顺序是商户排的，展示层不重排
    expect(table.findAll('dt').map(cell => cell.text())).toEqual(['材质', '尺寸'])
    expect(table.findAll('dd').map(cell => cell.text())).toEqual(['亚克力', '3.5-11.5cm'])
  })

  it('falls back to a text tile when a sku image fails to load', async () => {
    detail.product.value = product({
      skus: [sku({ id: 's1', imageUrl: 'https://cdn.example.com/broken.png' })]
    })
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    const tile = wrapper.get('[data-testid="market-detail-sku-s1"]')
    expect(tile.find('img').exists()).toBe(true)
    await tile.find('img').trigger('error')

    // 破图回退成纯文字块，选择器不崩；主图也因此回退到封面而不是裂图
    expect(tile.find('img').exists()).toBe(false)
    expect(tile.text()).toContain('默认')
    expect(wrapper.get('[data-testid="market-detail-cover"]').attributes('src')).toBe('https://cdn.example.com/cover.png')
  })

  it('suppresses unsafe sku image urls and clears failed sku images when productId changes', async () => {
    const brokenUrl = 'https://cdn.example.com/broken.png'
    detail.product.value = product({
      skus: [
        sku({ id: 's1', imageUrl: brokenUrl }),
        sku({ id: 's2', displayName: '不安全图', imageUrl: 'javascript:alert(1)' })
      ]
    })
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="market-detail-sku-s2"]').find('img').exists()).toBe(false)

    const firstTile = wrapper.get('[data-testid="market-detail-sku-s1"]')
    await firstTile.find('img').trigger('error')
    expect(firstTile.find('img').exists()).toBe(false)

    setMockRoute({ params: { id: '200' } })
    await flushPromises()
    expect(wrapper.get('[data-testid="market-detail-sku-s1"]').find('img').attributes('src')).toBe(brokenUrl)
  })

  // ------------------------------------------------------------------
  // 收藏
  // ------------------------------------------------------------------

  it('reflects the saved state the server reports on arrival', async () => {
    favoriteApi.fetchFavoritedProductIds.mockResolvedValue(['100'])

    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    expect(favoriteApi.fetchFavoritedProductIds).toHaveBeenCalledWith(['100'], expect.anything())
    expect(wrapper.get('[data-testid="market-detail-favorite"]').text()).toBe('已收藏')
  })

  it('does not ask about the saved state for a guest', async () => {
    // 游客的心形恒为空心，不必为此打一个必然 403 的请求
    authState.isAuthenticated.value = false

    mount(MarketDetailPage, { global })
    await flushPromises()

    expect(favoriteApi.fetchFavoritedProductIds).not.toHaveBeenCalled()
  })

  it('sends a guest to sign in instead of saving', async () => {
    authState.isAuthenticated.value = false
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="market-detail-favorite"]').trigger('click')
    await flushPromises()

    expect(openAuthDialog).toHaveBeenCalledWith('login')
    expect(favoriteApi.favoriteProduct).not.toHaveBeenCalled()
  })

  it('takes the saved state from the server response rather than flipping it locally', async () => {
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()
    expect(wrapper.get('[data-testid="market-detail-favorite"]').text()).toBe('收藏')

    await wrapper.get('[data-testid="market-detail-favorite"]').trigger('click')
    await flushPromises()

    expect(favoriteApi.favoriteProduct).toHaveBeenCalledWith('100', expect.anything())
    expect(wrapper.get('[data-testid="market-detail-favorite"]').text()).toBe('已收藏')

    await wrapper.get('[data-testid="market-detail-favorite"]').trigger('click')
    await flushPromises()

    expect(favoriteApi.unfavoriteProduct).toHaveBeenCalledWith('100', expect.anything())
    expect(wrapper.get('[data-testid="market-detail-favorite"]').text()).toBe('收藏')
  })

  it('stays usable when the saved state cannot be loaded', async () => {
    // 心形取不到不该打断看商品：保持空心，点一下仍然能收藏
    favoriteApi.fetchFavoritedProductIds.mockRejectedValue(new Error('boom'))

    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    const button = wrapper.get('[data-testid="market-detail-favorite"]')
    expect(button.text()).toBe('收藏')
    expect(button.attributes('disabled')).toBeUndefined()
  })

  describe('reviews', () => {
    const summary = {
      total: 3, averageScore: 3.7, positive: 2, neutral: 0, negative: 1, withImages: 1, systemDefaults: 0,
      countByScore: { 1: 1, 2: 0, 3: 0, 4: 0, 5: 2 }
    }
    const review = {
      id: '9001', productId: '100', productTitle: null, score: 1, sentiment: 'NEGATIVE',
      content: '和图片不一样', imageUrls: [], anonymous: true, systemDefault: false, author: null, skuName: '默认',
      createdAt: '2026-09-20T08:00:00Z', reply: null
    }

    it('shows the rating beside the seller and the review list below the specs', async () => {
      evaluationApi.fetchEvaluationSummary.mockResolvedValue(summary)
      evaluationApi.fetchProductEvaluations.mockResolvedValue({ ...EMPTY_PAGE, content: [review], totalElements: 1, totalPages: 1 })

      const wrapper = mount(MarketDetailPage, { global })
      await flushPromises()

      expect(evaluationApi.fetchEvaluationSummary).toHaveBeenCalledWith('100', expect.anything())
      expect(evaluationApi.fetchProductEvaluations).toHaveBeenCalledWith('100', { filter: 'all', page: 1, size: 10 }, expect.anything())
      const rating = wrapper.get('[data-testid="market-detail-rating"]').text()
      expect(rating).toContain('3.7')
      expect(rating).toContain('3 条评价')
      expect(wrapper.get('[data-testid="product-evaluations"]').text()).toContain('和图片不一样')
      expect(wrapper.get('[data-testid="evaluation-author"]').text()).toBe('匿名买家')
    })

    it('scrolls down to the reviews from the rating', async () => {
      evaluationApi.fetchEvaluationSummary.mockResolvedValue(summary)
      // jsdom 没有实现 scrollIntoView：临时补一个，用完还原
      const original = Element.prototype.scrollIntoView
      const scrollIntoView = vi.fn()
      Element.prototype.scrollIntoView = scrollIntoView
      const wrapper = mount(MarketDetailPage, { global, attachTo: document.body })
      try {
        await flushPromises()
        await wrapper.get('[data-testid="market-detail-rating"]').trigger('click')
        expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' })
      } finally {
        wrapper.unmount()
        Element.prototype.scrollIntoView = original
      }
    })

    it('has no rating entry before anyone reviewed, only the empty review section', async () => {
      const wrapper = mount(MarketDetailPage, { global })
      await flushPromises()

      expect(wrapper.find('[data-testid="market-detail-rating"]').exists()).toBe(false)
      expect(wrapper.get('[data-testid="product-evaluations-empty"]').text()).toBe('还没有人评价这件商品')
    })

    it('waits for the product before asking for its reviews', async () => {
      // 商品不存在/已下架时评价接口同样 404：并行发出去只会多弹两条一样的错误
      detail.product.value = null
      mount(MarketDetailPage, { global })
      await flushPromises()
      expect(evaluationApi.fetchEvaluationSummary).not.toHaveBeenCalled()

      detail.product.value = product()
      await flushPromises()
      expect(evaluationApi.fetchEvaluationSummary).toHaveBeenCalledWith('100', expect.anything())
    })
  })

  it('can still be saved when the product is sold out', async () => {
    // 买不了但可以收藏，等它补货——所以这个按钮不跟着 canPurchase 禁用
    detail.product.value = product({ soldOut: true })
    const wrapper = mount(MarketDetailPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="market-detail-buy"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="market-detail-favorite"]').attributes('disabled')).toBeUndefined()
  })
})
