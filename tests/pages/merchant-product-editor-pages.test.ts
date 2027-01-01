/**
 * 商户商品发布页（new.vue）与编辑页（[id]/edit.vue）的 UnsavedChangesGuard 与脏状态检测测试。
 *
 * 覆盖：
 * 1. 新建页初始干净可直接离开，修改字段或图册后触发离开确认，保存成功后先清脏状态再跳转（不弹二次确认）；
 * 2. 编辑页加载完商品后初始干净，修改字段触发离开确认，保存成功后先清脏状态再跳转（不弹二次确认）。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { navigateTo, resetNuxtImportMocks, routeLeaveGuards, setMockRoute } from '#imports'
import MerchantProductNewPage from '../../app/pages/merchant/products/new.vue'
import MerchantProductEditPage from '../../app/pages/merchant/products/[id]/edit.vue'
import MediaAssetLibraryDialog from '../../app/components/content/editor/MediaAssetLibraryDialog.vue'
import { useMerchantWorkspace } from '../../app/composables/commerce/useMerchantWorkspace'
import type { Product } from '../../app/features/commerce/model/product'

const merchantProductApi = vi.hoisted(() => ({
  fetchMyProduct: vi.fn(),
  createProductWorkspace: vi.fn(),
  updateProductWorkspace: vi.fn()
}))
vi.mock('../../app/features/commerce/api/merchantProduct', async importOriginal => ({
  ...(await importOriginal<typeof import('../../app/features/commerce/api/merchantProduct')>()),
  ...merchantProductApi
}))

const storefrontApi = vi.hoisted(() => ({ fetchStorefrontCategories: vi.fn() }))
vi.mock('../../app/features/commerce/api/storefront', async importOriginal => ({
  ...(await importOriginal<typeof import('../../app/features/commerce/api/storefront')>()),
  ...storefrontApi
}))

const mediaCatalogApi = vi.hoisted(() => ({ listMediaAssets: vi.fn() }))
vi.mock('../../app/features/media/api/assets', async importOriginal => ({
  ...(await importOriginal<typeof import('../../app/features/media/api/assets')>()),
  ...mediaCatalogApi
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const CATEGORIES = [
  { id: '1', parentId: null, slug: 'figure', displayName: '手办', description: null }
]

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

function buildProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: '31',
    merchantId: '11',
    categoryId: '1',
    title: '亚克力立牌',
    subtitle: null,
    description: null,
    coverUrl: 'https://cdn.example.com/a.png',
    videoUrl: null,
    imageUrls: ['https://cdn.example.com/a.png'],
    attributes: [],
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

describe('Merchant product editor routes · UnsavedChangesGuard', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useMerchantWorkspace().reset()
    storefrontApi.fetchStorefrontCategories.mockReset().mockResolvedValue(CATEGORIES)
    mediaCatalogApi.listMediaAssets.mockReset().mockResolvedValue({ items: [], nextCursor: undefined })
    merchantProductApi.fetchMyProduct.mockReset().mockResolvedValue(buildProduct())
    merchantProductApi.createProductWorkspace.mockReset().mockResolvedValue(buildProduct())
    merchantProductApi.updateProductWorkspace.mockReset().mockResolvedValue(buildProduct())
    for (const spy of Object.values(feedback)) spy.mockClear()
  })

  it('guards navigation on new product page for field and image edits, and clears dirty before post-save redirect', async () => {
    let guardAllowedAtRedirect: unknown = null
    vi.mocked(navigateTo).mockImplementation(async () => {
      guardAllowedAtRedirect = routeLeaveGuards.at(-1)?.()
    })

    const wrapper = mount(MerchantProductNewPage, { global })
    await flushPromises()

    const leave = () => routeLeaveGuards.at(-1)?.()
    expect(leave()).toBe(true)

    // Adding an image from media library marks the form dirty
    expect(wrapper.findComponent(MediaAssetLibraryDialog).exists()).toBe(false)
    await wrapper.get('[data-testid="product-gallery-library-btn"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    const mediaDialog = wrapper.findComponent(MediaAssetLibraryDialog)
    expect(mediaDialog.exists()).toBe(true)
    mediaDialog.vm.$emit('select', {
      id: 'm1',
      url: 'https://cdn.example.com/new.png',
      mimeType: 'image/png',
      fileName: 'new.png'
    })
    await nextTick()

    const imageDecision = leave()
    expect(imageDecision).toBeInstanceOf(Promise)
    await nextTick()
    expect(wrapper.find('[data-testid="unsaved-changes-dialog"]').exists()).toBe(true)
    await wrapper.get('[data-testid="unsaved-changes-stay"]').trigger('click')
    await expect(imageDecision).resolves.toBe(false)

    // Fill required fields and save draft
    await typeInto(wrapper, 'merchant-products-title', '新品立牌')
    await typeInto(wrapper, 'product-single-price-amount', '49.90')
    await typeInto(wrapper, 'product-single-stock', '10')
    await wrapper.get('[data-testid="merchant-products-save-draft"]').trigger('click')
    await flushPromises()

    expect(merchantProductApi.createProductWorkspace).toHaveBeenCalledOnce()
    expect(navigateTo).toHaveBeenCalledWith('/merchant/products')
    // Dirty state must already be cleared when navigateTo runs
    expect(guardAllowedAtRedirect).toBe(true)
    expect(wrapper.find('[data-testid="unsaved-changes-dialog"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('guards navigation on edit product page when modified and clears dirty before post-save redirect', async () => {
    setMockRoute({ params: { id: '31' } })
    let guardAllowedAtRedirect: unknown = null
    vi.mocked(navigateTo).mockImplementation(async () => {
      guardAllowedAtRedirect = routeLeaveGuards.at(-1)?.()
    })

    const wrapper = mount(MerchantProductEditPage, { global })
    await flushPromises()

    const leave = () => routeLeaveGuards.at(-1)?.()
    expect(leave()).toBe(true)

    await typeInto(wrapper, 'merchant-products-title', '改过标题的立牌')
    await nextTick()

    const decision = leave()
    expect(decision).toBeInstanceOf(Promise)
    await nextTick()
    expect(wrapper.find('[data-testid="unsaved-changes-dialog"]').exists()).toBe(true)
    await wrapper.get('[data-testid="unsaved-changes-stay"]').trigger('click')
    await expect(decision).resolves.toBe(false)

    await wrapper.get('[data-testid="merchant-products-save-draft"]').trigger('click')
    await flushPromises()

    expect(merchantProductApi.updateProductWorkspace).toHaveBeenCalledWith('31', expect.objectContaining({
      title: '改过标题的立牌'
    }), expect.anything())
    expect(navigateTo).toHaveBeenCalledWith('/merchant/products')
    expect(guardAllowedAtRedirect).toBe(true)
    expect(wrapper.find('[data-testid="unsaved-changes-dialog"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
