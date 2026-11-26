/**
 * 商户平台 · 商品列表与一体化商品发布/编辑工作台测试。
 *
 * 覆盖：
 * 1. 商品列表页的新建/编辑路由跳转、非在售商品彻底删除确认、快捷改价补货及停用店铺只读；
 * 2. 一体化工作台对既有分类、主图图册（首图即封面）、参数表、富文本详情与规格标识的无损往返；
 * 3. 单规格一步上架、多规格批量填充与编码判重、媒体库选图及停用分类兜底规则。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { navigateTo, resetNuxtImportMocks } from '#imports'
import ContentRichTextEditor from '../../app/components/content/editor/ContentRichTextEditor.vue'
import MediaAssetLibraryDialog from '../../app/components/content/editor/MediaAssetLibraryDialog.vue'
import MerchantProductEditorForm from '../../app/components/merchant/MerchantProductEditorForm.vue'
import MerchantProductsPage from '../../app/pages/merchant/products/index.vue'
import { useMerchantWorkspace } from '../../app/composables/commerce/useMerchantWorkspace'
import type { ProductWorkspaceInput } from '../../app/features/commerce/api/merchant-product'
import type { Product } from '../../app/features/commerce/model/product'

const shop = vi.hoisted(() => ({
  deleteProduct: vi.fn(),
  saveSku: vi.fn(),
  submitForListing: vi.fn(),
  delist: vi.fn(),
  products: [] as Product[]
}))

vi.mock('../../app/composables/commerce/useMerchantProducts', async () => {
  const { computed, ref: vueRef } = await import('vue')
  return {
    useMerchantProducts: () => ({
      products: vueRef(shop.products),
      status: vueRef(null),
      page: vueRef(1),
      totalPages: vueRef(1),
      totalElements: vueRef(shop.products.length),
      pending: vueRef(false),
      loaded: vueRef(true),
      loadFailed: vueRef(false),
      creating: vueRef(false),
      busyId: vueRef(null),
      isEmpty: computed(() => shop.products.length === 0),
      pageSize: 20,
      refresh: vi.fn(),
      switchStatus: vi.fn(),
      changePage: vi.fn(),
      createDraft: vi.fn(),
      editListing: vi.fn(),
      deleteProduct: shop.deleteProduct,
      submitForListing: shop.submitForListing,
      delist: shop.delist,
      saveSku: shop.saveSku,
      changeSkuActive: vi.fn(),
      removeSku: vi.fn()
    })
  }
})

const storefrontApi = vi.hoisted(() => ({ fetchStorefrontCategories: vi.fn() }))
vi.mock('../../app/features/commerce/api/storefront', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../app/features/commerce/api/storefront')>()),
  ...storefrontApi
}))

const mediaCatalogApi = vi.hoisted(() => ({ listMediaAssets: vi.fn() }))
vi.mock('../../app/features/content/api/content-media-assets', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../app/features/content/api/content-media-assets')>()),
  ...mediaCatalogApi
}))

const CATEGORIES = [
  { id: '1', parentId: null, slug: 'figure', displayName: '手办', description: null },
  { id: '11', parentId: '1', slug: 'prize', displayName: '景品', description: null }
]

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: '31',
    merchantId: '11',
    categoryId: null,
    title: '亚克力立牌',
    subtitle: null,
    description: null,
    coverUrl: 'https://cdn.example.com/a.png',
    imageUrls: ['https://cdn.example.com/a.png', 'https://cdn.example.com/b.png'],
    attributes: [{ name: '材质', value: '亚克力' }],
    status: 'DRAFT',
    reviewNote: null,
    reviewedAt: null,
    listedAt: null,
    skus: [{
      id: '901',
      skuCode: 'AC-01',
      displayName: '默认规格',
      imageUrl: null,
      priceAmount: '39.90',
      pricePoints: null,
      originalAmount: null,
      regularPriceAmount: null,
      regularPricePoints: null,
      stockQuantity: 25,
      position: 0,
      active: true,
      acceptsMoney: true,
      acceptsPoints: false
    }],
    ...overrides
  }
}

async function typeInto(wrapper: ReturnType<typeof mount>, testid: string, value: string) {
  const field = wrapper.get(`[data-testid="${testid}"]`)
  ;(field.element as HTMLInputElement).value = value
  await field.trigger('input')
}

async function mountEditor(target: Product | null, mode: 'create' | 'edit' = 'edit') {
  const submitted: ProductWorkspaceInput[] = []
  const wrapper = mount(MerchantProductEditorForm, {
    props: {
      mode,
      initialProduct: target,
      onSubmit: (payload: ProductWorkspaceInput) => { submitted.push(payload) }
    },
    global
  })
  await flushPromises()
  return { wrapper, submitted }
}

describe('merchant product workspace · gallery, specs and variants', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useMerchantWorkspace().reset()
    storefrontApi.fetchStorefrontCategories.mockReset().mockResolvedValue(CATEGORIES)
    mediaCatalogApi.listMediaAssets.mockReset().mockResolvedValue({ items: [], nextCursor: undefined })
  })

  it('carries existing gallery, cover, specs and SKU IDs through a title-only edit', async () => {
    const { wrapper, submitted } = await mountEditor(product())

    await typeInto(wrapper, 'merchant-products-title', '改过的标题')
    await wrapper.get('[data-testid="merchant-products-save-draft"]').trigger('click')

    expect(submitted).toHaveLength(1)
    expect(submitted[0]).toEqual(expect.objectContaining({
      title: '改过的标题',
      coverUrl: 'https://cdn.example.com/a.png',
      imageUrls: ['https://cdn.example.com/a.png', 'https://cdn.example.com/b.png'],
      attributes: [{ name: '材质', value: '亚克力' }],
      submit: false,
      skus: [expect.objectContaining({
        skuId: '901',
        skuCode: 'AC-01',
        displayName: '默认规格',
        priceAmount: '39.90',
        stockQuantity: 25,
        active: true
      })]
    }))
  })

  it('reorders main images and promotes the first image as coverUrl', async () => {
    const { wrapper, submitted } = await mountEditor(product())

    await wrapper.get('[data-testid="merchant-product-image-cover-1"]').trigger('click')
    await wrapper.get('[data-testid="merchant-products-save-draft"]').trigger('click')

    expect(submitted[0]).toEqual(expect.objectContaining({
      coverUrl: 'https://cdn.example.com/b.png',
      imageUrls: ['https://cdn.example.com/b.png', 'https://cdn.example.com/a.png']
    }))
  })

  it('adds main images from the media library and drops blank attribute rows', async () => {
    const { wrapper, submitted } = await mountEditor(product({ coverUrl: null, imageUrls: [], attributes: [] }))

    await wrapper.get('[data-testid="product-gallery-library-btn"]').trigger('click')
    await flushPromises()
    const library = wrapper.findComponent(MediaAssetLibraryDialog)
    library.vm.$emit('select-many', [
      { id: '501', originalFilename: 'cover.png', kind: 'IMAGE', mimeType: 'image/png', byteSize: 1024, width: 800, height: 800, durationMs: null, status: 'READY', createdAt: '2026-11-01T00:00:00Z', previewable: true }
    ])
    await flushPromises()

    await wrapper.get('[data-testid="merchant-product-attribute-add"]').trigger('click')
    await typeInto(wrapper, 'merchant-product-attribute-name-0', ' 尺寸 ')
    await typeInto(wrapper, 'merchant-product-attribute-value-0', ' 10cm ')
    await wrapper.get('[data-testid="merchant-product-attribute-add"]').trigger('click')

    await wrapper.get('[data-testid="merchant-products-save-draft"]').trigger('click')

    expect(submitted[0]).toEqual(expect.objectContaining({
      coverUrl: '/api/content/media-assets/501/content',
      imageUrls: ['/api/content/media-assets/501/content'],
      attributes: [{ name: '尺寸', value: '10cm' }]
    }))
  })

  it('preserves rich descriptions and blocks submission while image uploads are pending', async () => {
    const html = '<h2>材质</h2><p>说明</p><img src="/api/content/media-assets/42/content">'
    const { wrapper, submitted } = await mountEditor(product({ description: html }))
    const editor = wrapper.findComponent(ContentRichTextEditor)
    expect(editor.props('modelValue')).toBe(html)

    editor.vm.$emit('images-pending', true)
    await flushPromises()
    expect(wrapper.get('[data-testid="merchant-products-save-draft"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="merchant-products-submit-listing"]').attributes('disabled')).toBeDefined()

    editor.vm.$emit('images-pending', false)
    await flushPromises()
    await wrapper.get('[data-testid="merchant-products-save-draft"]').trigger('click')
    expect(submitted[0]).toEqual(expect.objectContaining({ description: html }))
  })

  it('creates and submits a single-variant product for listing in one step', async () => {
    const { wrapper, submitted } = await mountEditor(null, 'create')

    await typeInto(wrapper, 'merchant-products-title', '马国主题徽章')
    await typeInto(wrapper, 'product-single-price-points', '600')
    await typeInto(wrapper, 'product-single-stock', '50')
    await wrapper.get('[data-testid="merchant-products-submit-listing"]').trigger('click')

    expect(submitted).toHaveLength(1)
    expect(submitted[0]).toEqual(expect.objectContaining({
      title: '马国主题徽章',
      submit: true,
      skus: [expect.objectContaining({
        skuId: null,
        displayName: '默认规格',
        pricePoints: 600,
        stockQuantity: 50,
        active: true
      })]
    }))
  })

  it('supports multi-variant batch filling and blocks duplicate SKU codes', async () => {
    const { wrapper, submitted } = await mountEditor(null, 'create')

    await typeInto(wrapper, 'merchant-products-title', '角色套组挂件')
    await wrapper.get('[data-testid="product-variant-mode-multiple"]').trigger('click')
    await wrapper.get('[data-testid="product-sku-add-row"]').trigger('click')

    await typeInto(wrapper, 'product-sku-name-0', '紫悦款')
    await typeInto(wrapper, 'product-sku-name-1', '云宝款')

    await wrapper.get('[data-testid="product-sku-batch-points"]').setValue('1000')
    await wrapper.get('[data-testid="product-sku-batch-stock"]').setValue('20')
    await wrapper.get('[data-testid="product-sku-batch-apply"]').trigger('click')

    await wrapper.get('[data-testid="product-sku-code-0"]').setValue('FOE-01')
    await wrapper.get('[data-testid="product-sku-code-1"]').setValue('FOE-01')
    await flushPromises()

    expect(wrapper.find('[data-testid="product-sku-duplicate-code"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="merchant-products-submit-listing"]').attributes('disabled')).toBeDefined()

    await wrapper.get('[data-testid="product-sku-code-1"]').setValue('FOE-02')
    await flushPromises()
    await wrapper.get('[data-testid="merchant-products-submit-listing"]').trigger('click')

    expect(submitted).toHaveLength(1)
    expect(submitted[0]?.skus).toHaveLength(2)
    expect(submitted[0]?.skus[0]).toEqual(expect.objectContaining({ displayName: '紫悦款', skuCode: 'FOE-01', pricePoints: 1000, stockQuantity: 20 }))
    expect(submitted[0]?.skus[1]).toEqual(expect.objectContaining({ displayName: '云宝款', skuCode: 'FOE-02', pricePoints: 1000, stockQuantity: 20 }))
  })
})

describe('merchant product workspace · category handling', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useMerchantWorkspace().reset()
    storefrontApi.fetchStorefrontCategories.mockReset().mockResolvedValue(CATEGORIES)
  })

  function picker(wrapper: ReturnType<typeof mount>) {
    return wrapper.get('[data-testid="merchant-products-category"] [role="combobox"]')
  }

  it('keeps the current category through edits and warns when a category was retired', async () => {
    const { wrapper, submitted } = await mountEditor(product({ categoryId: '11' }))
    expect(picker(wrapper).text()).toContain('手办 / 景品')
    await wrapper.get('[data-testid="merchant-products-save-draft"]').trigger('click')
    expect(submitted[0]?.categoryId).toBe('11')

    const retired = await mountEditor(product({ categoryId: '99' }))
    expect(retired.wrapper.get('[data-testid="merchant-products-category-retired"]').text()).toBe('原分类已停用，请重新选择')
    await retired.wrapper.get('[data-testid="merchant-products-save-draft"]').trigger('click')
    expect(retired.submitted[0]?.categoryId).toBeNull()
  })

  it('retains the existing category when category loading fails', async () => {
    storefrontApi.fetchStorefrontCategories.mockRejectedValue(new Error('offline'))
    const { wrapper, submitted } = await mountEditor(product({ categoryId: '11' }))

    await wrapper.get('[data-testid="merchant-products-save-draft"]').trigger('click')
    expect(submitted[0]?.categoryId).toBe('11')
  })
})

describe('merchant products list · actions, deletion and suspended shop', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useMerchantWorkspace().reset()
    shop.products = []
    shop.deleteProduct.mockReset().mockResolvedValue(true)
    shop.saveSku.mockReset().mockResolvedValue(product())
  })

  it('navigates to dedicated create/edit pages and allows deleting delisted/draft products only', async () => {
    shop.products = [
      product({ id: '31', status: 'LISTED' }),
      product({ id: '32', title: '已下架吧唧', status: 'DELISTED' }),
      product({ id: '33', title: '违规商品', status: 'SUSPENDED', reviewNote: '违规' })
    ]
    const wrapper = mount(MerchantProductsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="merchant-products-create"]').trigger('click')
    expect(navigateTo).toHaveBeenCalledWith('/merchant/products/new')

    await wrapper.get('[data-testid="merchant-products-edit-31"]').trigger('click')
    expect(navigateTo).toHaveBeenCalledWith('/merchant/products/31/edit')

    // 在售与平台强制下架商品不展示删除按钮；已下架商品支持二次确认彻底删除
    expect(wrapper.find('[data-testid="merchant-products-delete-31"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="merchant-products-delete-33"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="merchant-products-delete-32"]').exists()).toBe(true)

    await wrapper.get('[data-testid="merchant-products-delete-32"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="merchant-products-delete-confirm"]').trigger('click')
    await flushPromises()
    expect(shop.deleteProduct).toHaveBeenCalledWith('32')
  })

  it('updates SKU price and stock inline via the quick dialog', async () => {
    shop.products = [product({ id: '31', status: 'LISTED' })]
    const wrapper = mount(MerchantProductsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="merchant-products-quick-sku-901"]').trigger('click')
    await flushPromises()
    await typeInto(wrapper, 'merchant-quick-sku-amount', '29.90')
    await typeInto(wrapper, 'merchant-quick-sku-stock', '88')
    await wrapper.get('[data-testid="merchant-quick-sku-save"]').trigger('click')
    await flushPromises()

    expect(shop.saveSku).toHaveBeenCalledWith('31', expect.objectContaining({
      skuId: '901',
      priceAmount: '29.90',
      stockQuantity: 88
    }))
  })

  it('leaves a suspended shop a read-only list and falls back on broken cover images', async () => {
    useMerchantWorkspace().workspace.value = {
      merchantId: '11', displayName: '夜流的小铺', summary: null, logoUrl: null, avatarUrl: null,
      status: 'SUSPENDED', tierCode: 'STANDARD', active: false, canFulfilOrders: true
    }
    shop.products = [product({ status: 'LISTED', coverUrl: 'https://cdn.example.com/missing.png' })]
    const wrapper = mount(MerchantProductsPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="merchant-products-product-31"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="merchant-products-create"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="merchant-products-edit-31"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="merchant-suspended-notice"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="merchant-products-view-31"]').attributes('href')).toBe('/market/31')

    await wrapper.get('[data-testid="merchant-products-product-31"] img').trigger('error')
    await flushPromises()
    expect(wrapper.find('[data-testid="merchant-product-cover-placeholder"]').exists()).toBe(true)
  })
})
