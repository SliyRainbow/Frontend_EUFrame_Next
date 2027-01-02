/**
 * 商品处置台。
 *
 * 回归守护：DataTable 的单元格插槽名是 `cell-<key>`——本页曾经写成裸 `<key>`，
 * 插槽静默不渲染，整行的处置按钮（通过/驳回/强制下架/删除）全部消失且无报错。
 * 这组测试直接断言按钮真实出现在行里。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import ProductsPage from '../../app/pages/admin/commerce/products.vue'
import type { AdminProduct } from '../../app/features/commerce/model/product'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'

const api = vi.hoisted(() => ({
  fetchAdminProducts: vi.fn(),
  approveProduct: vi.fn(),
  rejectProduct: vi.fn(),
  suspendProduct: vi.fn(),
  reinstateProduct: vi.fn(),
  editProductAsAdmin: vi.fn(),
  deleteProductAsAdmin: vi.fn()
}))
vi.mock('../../app/features/commerce/api/productReview', () => api)

const categoryApi = vi.hoisted(() => ({ fetchAdminCategories: vi.fn() }))
vi.mock('../../app/features/commerce/api/categoryAdmin', () => categoryApi)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

// Teleport 打桩后对话框内容渲染在 wrapper 内，才能用 data-testid 查询
const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' }, Teleport: true } }

function product(overrides: Partial<AdminProduct> = {}): AdminProduct {
  return {
    id: '1',
    merchantId: '7',
    categoryId: null,
    title: '帆布托特包',
    subtitle: null,
    description: null,
    coverUrl: null,
    videoUrl: null,
    imageUrls: [],
    attributes: [],
    status: 'IN_REVIEW',
    reviewNote: null,
    reviewedAt: null,
    listedAt: null,
    skus: [],
    reviewerUserId: null,
    ...overrides
  }
}

function pageOf(content: AdminProduct[]) {
  return { content, totalElements: content.length, totalPages: 1, number: 0, size: 20 }
}

describe('AdminCommerceProductsPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of Object.values(api)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    api.fetchAdminProducts.mockResolvedValue(pageOf([product()]))
  })

  it('renders the review actions inside the row for an IN_REVIEW product', async () => {
    const wrapper = mount(ProductsPage, { global })
    await flushPromises()

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(1)
    expect(rows[0]!.text()).toContain('帆布托特包')
    // 待审商品必须有处置按钮——插槽名写错时这里整组都不存在
    expect(wrapper.find('[data-testid="admin-products-approve-1"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-products-reject-1"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-products-edit-1"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-products-suspend-1"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-products-delete-1"]').exists()).toBe(true)
    // 无规格商品要显示"无规格"而不是空白
    expect(rows[0]!.text()).toContain('无规格')
  })

  it('approves the targeted row and reloads the queue', async () => {
    api.approveProduct.mockResolvedValue(product({ status: 'LISTED' }))
    const wrapper = mount(ProductsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-products-approve-1"]').trigger('click')
    await flushPromises()

    expect(api.approveProduct).toHaveBeenCalledWith('1', '', expect.objectContaining({ apiBase: 'http://localhost:8080', signal: expect.any(AbortSignal) }))
    expect(feedback.success).toHaveBeenCalledOnce()
    expect(api.fetchAdminProducts).toHaveBeenCalledTimes(2)
  })

  it('discards an approval response from the previous account without reloading or announcing it', async () => {
    let resolve!: (value: AdminProduct) => void
    api.approveProduct.mockReturnValue(new Promise((res) => { resolve = res }))
    const wrapper = mount(ProductsPage, { global })
    await flushPromises()
    await wrapper.get('[data-testid="admin-products-approve-1"]').trigger('click')
    useAuthSession().invalidateSession()
    resolve(product({ status: 'LISTED' }))
    await flushPromises()
    expect(api.approveProduct.mock.calls[0]![2].signal.aborted).toBe(true)
    expect(api.fetchAdminProducts).toHaveBeenCalledTimes(1)
    expect(feedback.success).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="admin-products-approve-1"]').exists()).toBe(false)
    wrapper.unmount()
  })
})

describe('AdminCommerceProductsPage · review detail', () => {
  const sku = {
    regularPriceAmount: '39.90', regularPricePoints: null, id: '21', skuCode: 'ACR-01', displayName: '标准款', imageUrl: 'https://cdn.example.com/sku.png',
    priceAmount: '39.90', pricePoints: null, originalAmount: '59.00', stockQuantity: 12,
    position: 0, active: true, acceptsMoney: true, acceptsPoints: false
  }
  const listing = product({
    title: '亚克力立牌',
    coverUrl: 'https://cdn.example.com/cover.png',
    imageUrls: ['https://cdn.example.com/a.png', 'https://cdn.example.com/b.png'],
    attributes: [{ name: '材质', value: '亚克力' }],
    description: '双面印刷，附底座。',
    skus: [sku, { ...sku, id: '22', displayName: '停产款', imageUrl: null, stockQuantity: null, active: false }]
  })

  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of Object.values(api)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    api.fetchAdminProducts.mockResolvedValue(pageOf([listing]))
  })

  async function settleAsyncDetail() {
    await vi.dynamicImportSettled()
    await flushPromises()
  }

  it('shows the cover in the row and opens the whole listing the buyer would see', async () => {
    const wrapper = mount(ProductsPage, { global })
    await flushPromises()

    expect(wrapper.findComponent({ name: 'AdminProductDetailDialog' }).exists()).toBe(false)
    expect(wrapper.get('[data-testid="admin-products-thumbnail-1"] img').attributes('src')).toBe('https://cdn.example.com/cover.png')
    expect(wrapper.get('tbody tr').text()).toContain('2 张图')

    await wrapper.get('[data-testid="admin-products-view-1"]').trigger('click')
    await settleAsyncDetail()

    expect(wrapper.findComponent({ name: 'AdminProductDetailDialog' }).exists()).toBe(true)

    // 每次都从 wrapper 重新查：Teleport 打桩后弹层重渲染会换掉节点，缓存的 DOMWrapper 会失联
    const detail = () => wrapper.get('[data-testid="admin-product-detail"]')
    // 图册按商品页的顺序：首图就是买家进页看到的主图；每张都链到原图、新标签页打开
    const main = detail().get('[data-testid="admin-product-detail-main-image"]')
    expect(main.attributes('href')).toBe('https://cdn.example.com/a.png')
    expect(main.attributes('target')).toBe('_blank')
    expect(main.attributes('rel')).toContain('noopener')
    expect(detail().get('[data-testid="admin-product-detail-image-1"]').attributes('href')).toBe('https://cdn.example.com/b.png')

    const firstSku = detail().get('[data-testid="admin-product-detail-sku-21"]')
    expect(firstSku.get('img').attributes('src')).toBe('https://cdn.example.com/sku.png')
    expect(firstSku.text()).toContain('¥39.90')
    expect(firstSku.text()).toContain('¥59.00')
    expect(firstSku.text()).toContain('在售')
    expect(detail().get('[data-testid="admin-product-detail-sku-22"]').text()).toContain('不限量')
    expect(detail().get('[data-testid="admin-product-detail-attributes"]').text()).toContain('亚克力')
    expect(detail().get('[data-testid="admin-product-detail-description"]').text()).toBe('双面印刷，附底座。')
  })

  it('approves straight from the detail and closes it after the reload', async () => {
    api.approveProduct.mockResolvedValue(product({ status: 'LISTED' }))
    const wrapper = mount(ProductsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-products-view-1"]').trigger('click')
    await settleAsyncDetail()
    await wrapper.get('[data-testid="admin-product-detail-approve"]').trigger('click')
    await flushPromises()

    expect(api.approveProduct).toHaveBeenCalledWith('1', '', expect.anything())
    expect(api.fetchAdminProducts).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="admin-product-detail"]').exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'AdminProductDetailDialog' }).exists()).toBe(true)
  })

  it('asks for a reason before rejecting from the detail', async () => {
    const wrapper = mount(ProductsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-products-view-1"]').trigger('click')
    await settleAsyncDetail()
    await wrapper.get('[data-testid="admin-product-detail-reject"]').trigger('click')

    expect(api.rejectProduct).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="admin-product-detail"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-products-reason-dialog"]').exists()).toBe(true)
  })

  it('falls back to the cover without a gallery and says so when there is no image at all', async () => {
    api.fetchAdminProducts.mockResolvedValue(pageOf([
      product({ id: '1', title: '有封面商品', imageUrls: [], coverUrl: 'https://cdn.example.com/cover.png' }),
      product({ id: '2', title: '无图商品', imageUrls: [], coverUrl: null, status: 'LISTED' })
    ]))
    const wrapper = mount(ProductsPage, { global })
    await flushPromises()

    expect(wrapper.findComponent({ name: 'AdminProductDetailDialog' }).exists()).toBe(false)

    await wrapper.get('[data-testid="admin-products-view-1"]').trigger('click')
    await settleAsyncDetail()
    expect(wrapper.findComponent({ name: 'AdminProductDetailDialog' }).exists()).toBe(true)
    expect(wrapper.get('[data-testid="admin-product-detail-main-image"]').attributes('href')).toBe('https://cdn.example.com/cover.png')
    expect(wrapper.find('[data-testid="admin-product-detail-gallery"]').exists()).toBe(false)

    await wrapper.get('[data-testid="admin-product-detail"] .ui-dialog-btn--text').trigger('click')
    expect(wrapper.find('[data-testid="admin-product-detail"]').exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'AdminProductDetailDialog' }).exists()).toBe(true)

    await wrapper.get('[data-testid="admin-products-view-2"]').trigger('click')
    expect(wrapper.get('[data-testid="admin-product-detail"]').attributes('aria-label')).toBe('无图商品')
    expect(wrapper.find('[data-testid="admin-product-detail-no-image"]').exists()).toBe(true)
    // 审核队列之外没有通过/驳回可点
    expect(wrapper.find('[data-testid="admin-product-detail-approve"]').exists()).toBe(false)
  })

  it('drops failed gallery images, falls back to cover, and resets failed state when switching products', async () => {
    api.fetchAdminProducts.mockResolvedValue(pageOf([
      product({
        id: '1',
        title: '商品一',
        coverUrl: 'https://cdn.example.com/cover.png',
        imageUrls: ['https://cdn.example.com/broken.png', 'https://cdn.example.com/ok.png']
      }),
      product({
        id: '2',
        title: '商品二',
        coverUrl: null,
        imageUrls: ['https://cdn.example.com/broken.png']
      })
    ]))
    const wrapper = mount(ProductsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-products-view-1"]').trigger('click')
    await settleAsyncDetail()
    expect(wrapper.get('[data-testid="admin-product-detail-main-image"]').attributes('href')).toBe('https://cdn.example.com/broken.png')

    await wrapper.get('[data-testid="admin-product-detail-main-image"] img').trigger('error')
    expect(wrapper.get('[data-testid="admin-product-detail-main-image"]').attributes('href')).toBe('https://cdn.example.com/ok.png')
    expect(wrapper.find('[data-testid="admin-product-detail-gallery"]').exists()).toBe(false)

    await wrapper.get('[data-testid="admin-product-detail-main-image"] img').trigger('error')
    expect(wrapper.get('[data-testid="admin-product-detail-main-image"]').attributes('href')).toBe('https://cdn.example.com/cover.png')

    await wrapper.get('[data-testid="admin-product-detail"] .ui-dialog-btn--text').trigger('click')
    await wrapper.get('[data-testid="admin-products-view-2"]').trigger('click')
    expect(wrapper.get('[data-testid="admin-product-detail-main-image"]').attributes('href')).toBe('https://cdn.example.com/broken.png')
  })
})

/**
 * 修改商品是整体替换（标题、副标题、详情、封面、分类一起提交）：表单曾经从不带 categoryId，
 * 每改一次商品，分类就被清空一次。这组测试钉住分类预填、原样提交、可改、停用时预选「不分类」，
 * 以及分类取不到时保留原分类——宁可不让改分类，也不能悄悄清掉它。
 */
describe('AdminCommerceProductsPage · edit keeps the category', () => {
  // 分类 id 已在接口层统一成字符串，与商品上的 categoryId 直接比较
  const categories = [
    { id: '1', parentId: null, slug: 'goods', displayName: '周边', description: null, position: 10, active: true },
    { id: '2', parentId: '1', slug: 'stand', displayName: '立牌', description: null, position: 10, active: true },
    { id: '3', parentId: '1', slug: 'badge', displayName: '徽章', description: null, position: 20, active: false },
    { id: '6', parentId: null, slug: 'books', displayName: '书籍', description: null, position: 30, active: true }
  ]

  async function openEdit(categoryId: string | null) {
    api.fetchAdminProducts.mockResolvedValue(pageOf([product({ status: 'LISTED', categoryId, subtitle: '双面印刷' })]))
    const wrapper = mount(ProductsPage, { global })
    await flushPromises()
    await wrapper.get('[data-testid="admin-products-edit-1"]').trigger('click')
    await flushPromises()
    return wrapper
  }

  async function save(wrapper: ReturnType<typeof mount>) {
    await wrapper.get('[data-testid="admin-products-edit-confirm"]').trigger('click')
    await flushPromises()
  }

  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of Object.values(api)) mock.mockReset()
    categoryApi.fetchAdminCategories.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    categoryApi.fetchAdminCategories.mockResolvedValue(categories)
    api.editProductAsAdmin.mockResolvedValue(product())
  })

  it('prefills the current category and submits it back', async () => {
    const wrapper = await openEdit('2')

    expect(categoryApi.fetchAdminCategories).toHaveBeenCalledOnce()
    const select = wrapper.get('[data-testid="admin-products-edit-category-select"]')
    expect(select.attributes('value')).toBe('2')
    expect(wrapper.find('[data-testid="admin-products-category-notice"]').exists()).toBe(false)

    await save(wrapper)

    expect(api.editProductAsAdmin).toHaveBeenCalledWith('1', {
      title: '帆布托特包', subtitle: '双面印刷', description: null, coverUrl: null, categoryId: '2'
    }, expect.objectContaining({ apiBase: 'http://localhost:8080', signal: expect.any(AbortSignal) }))
  })

  it('offers only active categories, children under their parent, plus uncategorised', async () => {
    const wrapper = await openEdit(null)

    const select = wrapper.get('[data-testid="admin-products-edit-category-select"]')
    expect(select.attributes('value')).toBe('')
    expect(wrapper.find('[data-testid="admin-products-edit-category-select-none"]').text()).toBe('未分类')
    expect(wrapper.find('[data-testid="admin-products-edit-category-select-option-1"]').exists()).toBe(true)
    // 子分类在框里显示「上级 / 子分类」
    expect(wrapper.get('[data-testid="admin-products-edit-category-select-option-2"]').attributes('display-text')).toBe('周边 / 立牌')
    expect(wrapper.find('[data-testid="admin-products-edit-category-select-option-3"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-products-edit-category-select-option-6"]').exists()).toBe(true)
  })

  it('submits a newly picked category, or none', async () => {
    const wrapper = await openEdit('2')

    const select = wrapper.get('[data-testid="admin-products-edit-category-select"]')
    ;(select.element as HTMLElement & { value: string }).value = '6'
    await select.trigger('change')
    await save(wrapper)
    expect(api.editProductAsAdmin).toHaveBeenLastCalledWith('1', expect.objectContaining({ categoryId: '6' }), expect.anything())

    await wrapper.get('[data-testid="admin-products-edit-1"]').trigger('click')
    await flushPromises()
    const again = wrapper.get('[data-testid="admin-products-edit-category-select"]')
    ;(again.element as HTMLElement & { value: string }).value = ''
    await again.trigger('change')
    await save(wrapper)
    expect(api.editProductAsAdmin).toHaveBeenLastCalledWith('1', expect.objectContaining({ categoryId: null }), expect.anything())
    // 分类列表只取一次
    expect(categoryApi.fetchAdminCategories).toHaveBeenCalledOnce()
  })

  it('preselects uncategorised and says why when the current category is inactive', async () => {
    const wrapper = await openEdit('3')

    expect(wrapper.get('[data-testid="admin-products-edit-category-select"]').attributes('value')).toBe('')
    const notice = wrapper.get('[data-testid="admin-products-category-notice"]').text()
    expect(notice).toContain('「徽章」')
    expect(notice).toContain('未分类')

    await save(wrapper)
    expect(api.editProductAsAdmin).toHaveBeenCalledWith('1', expect.objectContaining({ categoryId: null }), expect.anything())
  })

  it('keeps the original category when the categories cannot be loaded', async () => {
    categoryApi.fetchAdminCategories.mockRejectedValue(new Error('network down'))
    const wrapper = await openEdit('3')

    expect(wrapper.find('[data-testid="admin-products-edit-category-select"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="admin-products-category-failed"]').text()).toContain('保留商品原有分类')

    await save(wrapper)
    expect(api.editProductAsAdmin).toHaveBeenCalledWith('1', expect.objectContaining({ categoryId: '3' }), expect.anything())
  })
})
