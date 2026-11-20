/**
 * 商户平台 · 我的商品：分类、图册与参数的编辑往返，以及停用店铺的只读。
 *
 * 钉住这条最容易悄悄丢数据的路径——分类/图册/参数按整体替换提交，
 * 「只改标题」如果没把现有的带回去，后端会把它们当成"清空"照做。
 * 这类损坏不会报错，只会在买家打开详情页时表现成图没了、按分类筛不出来了
 * （分类就曾因为表单从不提交而每次编辑都被清空）。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import MerchantProductsPage from '../../app/pages/merchant/products.vue'
import { useMerchantWorkspace } from '../../app/composables/commerce/useMerchantWorkspace'
import type { Product } from '../../app/features/commerce/model/product'
import ContentRichTextEditor from '../../app/components/content/editor/ContentRichTextEditor.vue'

const shop = vi.hoisted(() => ({
  editListing: vi.fn(),
  createDraft: vi.fn(),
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
      createDraft: shop.createDraft,
      editListing: shop.editListing,
      submitForListing: vi.fn(),
      delist: vi.fn(),
      saveSku: vi.fn(),
      changeSkuActive: vi.fn(),
      removeSku: vi.fn()
    })
  }
})

// 分类选择用店面的分类接口（只含启用的，两级）
const storefrontApi = vi.hoisted(() => ({ fetchStorefrontCategories: vi.fn() }))
vi.mock('../../app/features/commerce/api/storefront', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../app/features/commerce/api/storefront')>()),
  ...storefrontApi
}))

const CATEGORIES = [
  { id: '1', parentId: null, slug: 'figure', displayName: '手办', description: null },
  { id: '11', parentId: '1', slug: 'prize', displayName: '景品', description: null }
]

// ModalDialog 内容是 Teleport 出去的；打桩后才能在 wrapper 里查到
const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' }, Teleport: true } }

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: '31',
    merchantId: '11',
    categoryId: null,
    title: '亚克力立牌',
    subtitle: null,
    description: null,
    coverUrl: 'https://cdn.example.com/cover.png',
    imageUrls: ['https://cdn.example.com/a.png', 'https://cdn.example.com/b.png'],
    attributes: [{ name: '材质', value: '亚克力' }],
    status: 'DRAFT',
    reviewNote: null,
    reviewedAt: null,
    listedAt: null,
    skus: [],
    ...overrides
  }
}

/** 挂页面并点开某件商品的编辑对话框——走真实入口，不去戳组件内部状态。 */
async function openEditor(target: Product) {
  shop.products = [target]
  const wrapper = mount(MerchantProductsPage, { global })
  await flushPromises()
  await wrapper.get(`[data-testid="merchant-products-edit-${target.id}"]`).trigger('click')
  await flushPromises()
  return wrapper
}

async function typeInto(wrapper: ReturnType<typeof mount>, testid: string, value: string) {
  const field = wrapper.get(`[data-testid="${testid}"]`)
  ;(field.element as HTMLInputElement).value = value
  await field.trigger('input')
}

describe('merchant products · gallery and specs', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    // 商户身份存在共享的 useState 里，不清会让停用用例的店铺状态渗进这里
    useMerchantWorkspace().reset()
    shop.products = []
    shop.editListing.mockReset().mockResolvedValue(undefined)
    shop.createDraft.mockReset().mockResolvedValue(undefined)
    storefrontApi.fetchStorefrontCategories.mockReset().mockResolvedValue(CATEGORIES)
  })

  it('carries the existing gallery and specs through an edit that only touches the title', async () => {
    const wrapper = await openEditor(product())

    await typeInto(wrapper, 'merchant-products-title', '改过的标题')
    await wrapper.get('[data-testid="merchant-products-product-save"]').trigger('click')

    expect(shop.editListing).toHaveBeenCalledWith('31', expect.objectContaining({
      title: '改过的标题',
      imageUrls: ['https://cdn.example.com/a.png', 'https://cdn.example.com/b.png'],
      attributes: [{ name: '材质', value: '亚克力' }]
    }))
  })

  it('preserves escaped characters and line breaks in canonical descriptions', async () => {
    const wrapper = await openEditor(product({ description: '<p>材质 &lt;天然&gt;<br>第二行 &amp; 说明</p>' }))
    const editor = wrapper.findComponent(ContentRichTextEditor)
    expect(editor.props('modelValue')).toBe('<p>材质 &lt;天然&gt;<br>第二行 &amp; 说明</p>')
    await wrapper.get('[data-testid="merchant-products-product-save"]').trigger('click')
    expect(shop.editListing).toHaveBeenCalledWith('31', expect.objectContaining({
      description: '<p>材质 &lt;天然&gt;<br>第二行 &amp; 说明</p>'
    }))
  })

  it('keeps rich descriptions and blocks saving until pending image tasks are resolved', async () => {
    const html = '<h2>材质</h2><p>说明</p><img src="/api/content/media-assets/42/content">'
    const wrapper = await openEditor(product({ description: html }))
    const editor = wrapper.findComponent(ContentRichTextEditor)
    expect(editor.props('modelValue')).toBe(html)
    editor.vm.$emit('images-pending', true)
    await flushPromises()
    expect(wrapper.get('[data-testid="merchant-products-product-save"]').attributes('disabled')).toBeDefined()
    await wrapper.get('[data-testid="merchant-products-product-save"]').trigger('click')
    expect(shop.editListing).not.toHaveBeenCalled()
    editor.vm.$emit('images-pending', false)
    await flushPromises()
    await wrapper.get('[data-testid="merchant-products-product-save"]').trigger('click')
    expect(shop.editListing).toHaveBeenCalledWith('31', expect.objectContaining({ description: html }))
  })

  it('submits images and specs the merchant just added', async () => {
    const wrapper = await openEditor(product({ imageUrls: [], attributes: [] }))

    await wrapper.get('[data-testid="merchant-product-image-add"]').trigger('click')
    await typeInto(wrapper, 'merchant-product-image-url-0', ' https://cdn.example.com/new.png ')
    await wrapper.get('[data-testid="merchant-product-attribute-add"]').trigger('click')
    await typeInto(wrapper, 'merchant-product-attribute-name-0', ' 尺寸 ')
    await typeInto(wrapper, 'merchant-product-attribute-value-0', ' 10cm ')
    await wrapper.get('[data-testid="merchant-products-product-save"]').trigger('click')

    // 顺手去掉首尾空格：商户从别处粘贴 URL 很容易带上
    expect(shop.editListing).toHaveBeenCalledWith('31', expect.objectContaining({
      imageUrls: ['https://cdn.example.com/new.png'],
      attributes: [{ name: '尺寸', value: '10cm' }]
    }))
  })

  it('discards abandoned edits when the dialog is reopened', async () => {
    const target = product()
    const wrapper = await openEditor(target)

    await wrapper.get('[data-testid="merchant-product-image-remove-0"]').trigger('click')
    await wrapper.get('[data-testid="merchant-products-edit-31"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="merchant-products-product-save"]').trigger('click')

    // 取消后重新打开，表单要回到服务端那一份，而不是留着上次没保存的删除
    expect(shop.editListing).toHaveBeenCalledWith('31', expect.objectContaining({
      imageUrls: ['https://cdn.example.com/a.png', 'https://cdn.example.com/b.png']
    }))
  })

  it('reorders the gallery and submits the new order', async () => {
    const wrapper = await openEditor(product())

    await wrapper.get('[data-testid="merchant-product-image-down-0"]').trigger('click')
    await wrapper.get('[data-testid="merchant-products-product-save"]').trigger('click')

    expect(shop.editListing).toHaveBeenCalledWith('31', expect.objectContaining({
      imageUrls: ['https://cdn.example.com/b.png', 'https://cdn.example.com/a.png']
    }))
  })

  it('drops rows the merchant added but never filled in', async () => {
    const wrapper = await openEditor(product({ imageUrls: [], attributes: [] }))

    await wrapper.get('[data-testid="merchant-product-image-add"]').trigger('click')
    await wrapper.get('[data-testid="merchant-product-attribute-add"]').trigger('click')
    await wrapper.get('[data-testid="merchant-products-product-save"]').trigger('click')

    // 空占位行提交上去会被后端以业务错误拒掉，商户只会看到一条摸不着头脑的报错
    expect(shop.editListing).toHaveBeenCalledWith('31', expect.objectContaining({
      imageUrls: [],
      attributes: []
    }))
  })

  it('starts a new product with an empty gallery rather than the last edited one', async () => {
    const wrapper = await openEditor(product())

    await wrapper.get('[data-testid="merchant-products-create"]').trigger('click')
    await flushPromises()
    await typeInto(wrapper, 'merchant-products-title', '新商品')
    await wrapper.get('[data-testid="merchant-products-product-save"]').trigger('click')

    expect(shop.createDraft).toHaveBeenCalledWith(expect.objectContaining({
      imageUrls: [],
      attributes: []
    }))
  })
})

describe('merchant products · category', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useMerchantWorkspace().reset()
    shop.products = []
    shop.editListing.mockReset().mockResolvedValue(undefined)
    shop.createDraft.mockReset().mockResolvedValue(undefined)
    storefrontApi.fetchStorefrontCategories.mockReset().mockResolvedValue(CATEGORIES)
  })

  function picker(wrapper: ReturnType<typeof mount>) {
    return wrapper.get('[data-testid="merchant-products-category"] [role="combobox"]')
  }

  it('keeps the current category, gallery and specs through an edit that only touches the title', async () => {
    const wrapper = await openEditor(product({ categoryId: '11' }))

    expect(picker(wrapper).text()).toContain('手办 / 景品')
    await typeInto(wrapper, 'merchant-products-title', '改过的标题')
    await wrapper.get('[data-testid="merchant-products-product-save"]').trigger('click')

    expect(shop.editListing).toHaveBeenCalledWith('31', expect.objectContaining({
      title: '改过的标题',
      categoryId: '11',
      imageUrls: ['https://cdn.example.com/a.png', 'https://cdn.example.com/b.png'],
      attributes: [{ name: '材质', value: '亚克力' }]
    }))
  })

  it('submits the category the merchant picks, or none', async () => {
    const wrapper = await openEditor(product())

    await picker(wrapper).trigger('click')
    await wrapper.findAll('[data-testid="merchant-products-category"] [role="option"]')[1]!.trigger('pointerdown')
    await wrapper.get('[data-testid="merchant-products-product-save"]').trigger('click')
    expect(shop.editListing).toHaveBeenLastCalledWith('31', expect.objectContaining({ categoryId: '1' }))

    await wrapper.get('[data-testid="merchant-products-edit-31"]').trigger('click')
    await flushPromises()
    await picker(wrapper).trigger('click')
    await wrapper.findAll('[data-testid="merchant-products-category"] [role="option"]')[0]!.trigger('pointerdown')
    await wrapper.get('[data-testid="merchant-products-product-save"]').trigger('click')
    expect(shop.editListing).toHaveBeenLastCalledWith('31', expect.objectContaining({ categoryId: null }))
  })

  it('lets a new product start in a category', async () => {
    const wrapper = await openEditor(product())

    await wrapper.get('[data-testid="merchant-products-create"]').trigger('click')
    await flushPromises()
    await typeInto(wrapper, 'merchant-products-title', '新商品')
    await picker(wrapper).trigger('click')
    await wrapper.findAll('[data-testid="merchant-products-category"] [role="option"]')[2]!.trigger('pointerdown')
    await wrapper.get('[data-testid="merchant-products-product-save"]').trigger('click')

    expect(shop.createDraft).toHaveBeenCalledWith(expect.objectContaining({ title: '新商品', categoryId: '11' }))
  })

  it('does not write a retired category back, and tells the merchant to pick again', async () => {
    const wrapper = await openEditor(product({ categoryId: '99' }))

    expect(wrapper.get('[data-testid="merchant-products-category-retired"]').text()).toBe('原分类已停用，请重新选择')
    await wrapper.get('[data-testid="merchant-products-product-save"]').trigger('click')

    expect(shop.editListing).toHaveBeenCalledWith('31', expect.objectContaining({ categoryId: null }))
  })

  it('keeps the current category when the list cannot be loaded', async () => {
    storefrontApi.fetchStorefrontCategories.mockRejectedValue(new Error('offline'))
    const wrapper = await openEditor(product({ categoryId: '11' }))

    await wrapper.get('[data-testid="merchant-products-product-save"]').trigger('click')

    // 编辑是整体替换：这时送 null 等于悄悄清掉分类
    expect(shop.editListing).toHaveBeenCalledWith('31', expect.objectContaining({ categoryId: '11' }))
  })
})

describe('merchant products · suspended shop', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useMerchantWorkspace().reset()
    shop.products = []
  })

  it('leaves a suspended shop a read-only list', async () => {
    // 工作台由守卫在进页前取好，页面只读这份共享状态
    useMerchantWorkspace().workspace.value = {
      merchantId: '11', displayName: '夜流的小铺', summary: null, logoUrl: null, avatarUrl: null,
      status: 'SUSPENDED', tierCode: 'STANDARD', active: false, canFulfilOrders: true
    }
    shop.products = [product()]
    const wrapper = mount(MerchantProductsPage, { global })
    await flushPromises()

    // 商品照看；建、改、配规格、上架后端都会拒，入口一律收起并说明原因
    expect(wrapper.find('[data-testid="merchant-products-product-31"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="merchant-products-create"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="merchant-products-edit-31"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="merchant-products-add-sku-31"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="merchant-products-submit-31"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="merchant-suspended-notice"]').exists()).toBe(true)
  })
})
