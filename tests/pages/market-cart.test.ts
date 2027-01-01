/**
 * 购物车页。
 *
 * 钉住：按商户分组渲染（失效商品沉底）、步进器改数量就地更新且不超过单个规格的件数上限、
 * 失效条目不可勾选、底部结算栏的合计与去结算（在本页弹出确认订单，交出勾选的条目）。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { resetNuxtImportMocks, useState } from '#imports'
import CartPage from '../../app/pages/market/cart.vue'
import type { CartItem } from '../../app/features/commerce/model/cart'

const cartApi = vi.hoisted(() => ({
  fetchCart: vi.fn(),
  addCartItem: vi.fn(),
  changeCartItemQuantity: vi.fn(),
  removeCartItems: vi.fn()
}))
vi.mock('../../app/features/commerce/api/cart', () => cartApi)

// 确认订单弹窗自己的行为在 checkout-dialog.test.ts 里测；这里只看页面交给它的来源
const CheckoutDialogStub = defineComponent({
  name: 'CheckoutDialog',
  props: { source: { type: Object, default: null } },
  template: '<div data-testid="checkout-dialog-stub" />'
})

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    CheckoutDialog: CheckoutDialogStub
  }
}

function checkoutItemIds(wrapper: ReturnType<typeof mount>): string[] | null {
  const dialog = wrapper.findComponent(CheckoutDialogStub)
  if (!dialog.exists()) return null
  const source = dialog.props('source') as { items: CartItem[] } | null
  return source ? source.items.map(entry => entry.itemId) : null
}

function item(overrides: Partial<CartItem> = {}): CartItem {
  return {
    itemId: '11',
    skuId: '21',
    productId: '31',
    productTitle: '亚克力立牌',
    coverUrl: null,
    skuName: '标准款',
    priceAmount: '39.90',
    pricePoints: null,
    quantity: 2,
    merchantId: '41',
    merchantName: '周边小铺', merchantAvatarUrl: null,
    available: true,
    unavailableReason: null,
    ...overrides
  }
}

function threeItems(): CartItem[] {
  return [
    item(),
    item({ itemId: '12', skuId: '22', productTitle: '徽章', priceAmount: '10.10', quantity: 1, merchantId: '42', merchantName: '另一家' }),
    item({
      itemId: '13', skuId: '23', productId: null, productTitle: null, skuName: null,
      priceAmount: null, pricePoints: null, merchantId: null, merchantName: null,
      available: false, unavailableReason: '商品已下架'
    })
  ]
}

describe('MarketCartPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of Object.values(cartApi)) mock.mockReset()
    cartApi.fetchCart.mockResolvedValue(threeItems())
    cartApi.changeCartItemQuantity.mockImplementation(async (itemId: string, quantity: number) =>
      item({ itemId, quantity }))
    cartApi.removeCartItems.mockResolvedValue(undefined)
  })

  it('renders merchant groups with unavailable items in a trailing greyed group', async () => {
    const wrapper = mount(CartPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="cart-group-41"]').text()).toContain('周边小铺')
    expect(wrapper.get('[data-testid="cart-group-42"]').text()).toContain('另一家')
    const unavailable = wrapper.get('[data-testid="cart-group-unavailable"]')
    expect(unavailable.text()).toContain('失效商品')
    expect(wrapper.get('[data-testid="cart-unavailable-reason-13"]').text()).toBe('商品已下架')
    // 失效条目不可勾选
    expect(wrapper.get('[data-testid="cart-select-13"]').attributes('disabled')).toBeDefined()
  })

  it('steps quantity through the api and updates the row in place', async () => {
    const wrapper = mount(CartPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="cart-quantity-11-plus"]').trigger('click')
    await flushPromises()

    expect(cartApi.changeCartItemQuantity).toHaveBeenCalledWith('11', 3, expect.anything())
    expect(wrapper.get('[data-testid="cart-quantity-11"]').text()).toBe('3')
    // 数量为 1 的行减号禁用（item 12 数量是 1）
    expect(wrapper.get('[data-testid="cart-quantity-12-minus"]').attributes('disabled')).toBeDefined()
  })

  it('stops the stepper at the per-variant limit the server enforces', async () => {
    cartApi.fetchCart.mockResolvedValue([item({ quantity: 999 })])
    const wrapper = mount(CartPage, { global })
    await flushPromises()

    // 同一规格最多 999 件：再加只会被后端拒掉
    expect(wrapper.get('[data-testid="cart-quantity-11-plus"]').attributes('disabled')).toBeDefined()
  })

  it('lets the buyer reduce a quantity after stock drops and then check out', async () => {
    cartApi.fetchCart.mockResolvedValue([item({ quantity: 2, maxQuantity: 1, available: false, unavailableReason: '库存不足' })])
    const wrapper = mount(CartPage, { global })
    await flushPromises()
    expect(wrapper.get('[data-testid="cart-select-11"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="cart-quantity-11-plus"]').attributes('disabled')).toBeDefined()
    await wrapper.get('[data-testid="cart-quantity-11-minus"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="cart-select-11"]').trigger('change')
    await wrapper.get('[data-testid="cart-checkout"]').trigger('click')
    expect(checkoutItemIds(wrapper)).toEqual(['11'])
  })

  it('applies edits per row and waits for selected rows before checkout', async () => {
    const updating = Promise.withResolvers<CartItem>()
    cartApi.changeCartItemQuantity.mockReturnValueOnce(updating.promise)
    const wrapper = mount(CartPage, { global })
    await flushPromises()
    await wrapper.get('[data-testid="cart-select-11"]').trigger('change')
    await wrapper.get('[data-testid="cart-quantity-11-plus"]').trigger('click')
    expect(wrapper.get('[data-testid="cart-checkout"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="cart-remove-11"]').attributes('disabled')).toBeDefined()
    await wrapper.get('[data-testid="cart-remove-12"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="cart-item-12"]').exists()).toBe(false)
    updating.resolve(item({ quantity: 3 }))
    await flushPromises()
    expect(wrapper.get('[data-testid="cart-checkout"]').attributes('disabled')).toBeUndefined()
  })

  it('clears the selection and discards a previous account’s pending update when the session changes', async () => {
    const user = useState('auth-session-user', () => ({ id: '7', role: 'USER' }))
    const updating = Promise.withResolvers<CartItem>()
    cartApi.changeCartItemQuantity.mockReturnValueOnce(updating.promise)
    const wrapper = mount(CartPage, { global })
    await flushPromises()
    await wrapper.get('[data-testid="cart-select-11"]').trigger('change')
    await wrapper.get('[data-testid="cart-quantity-11-plus"]').trigger('click')
    cartApi.fetchCart.mockResolvedValue([item({ productTitle: '新账号商品', quantity: 1 })])
    user.value = { id: '8', role: 'USER' }
    await flushPromises()
    updating.resolve(item({ quantity: 3 }))
    await flushPromises()
    expect(wrapper.get('[data-testid="cart-item-11"]').text()).toContain('新账号商品')
    expect(wrapper.get('[data-testid="cart-selected-count"]').text()).toContain('0')
    expect(wrapper.get('[data-testid="cart-quantity-11"]').text()).toBe('1')
    wrapper.unmount()
  })

  it('selects items, totals them exactly and opens the order confirmation with the picked items', async () => {
    const wrapper = mount(CartPage, { global })
    await flushPromises()

    // 未选时不能结算
    expect(wrapper.get('[data-testid="cart-checkout"]').attributes('disabled')).toBeDefined()

    await wrapper.get('[data-testid="cart-select-11"]').trigger('change')
    await wrapper.get('[data-testid="cart-select-12"]').trigger('change')

    expect(wrapper.get('[data-testid="cart-selected-count"]').text()).toContain('3')
    // 39.90×2 + 10.10×1 = 89.90，精确字符串求和
    expect(wrapper.get('[data-testid="cart-total"]').text()).toContain('¥89.90')

    expect(wrapper.findComponent(CheckoutDialogStub).exists()).toBe(false)
    expect(checkoutItemIds(wrapper)).toBeNull()
    await wrapper.get('[data-testid="cart-checkout"]').trigger('click')
    await flushPromises()
    expect(wrapper.findComponent(CheckoutDialogStub).exists()).toBe(true)
    expect(checkoutItemIds(wrapper)).toEqual(['11', '12'])

    wrapper.findComponent(CheckoutDialogStub).vm.$emit('close')
    await flushPromises()
    // 关闭后保持挂载以保留 ModalDialog 退场过渡
    expect(wrapper.findComponent(CheckoutDialogStub).exists()).toBe(true)
    expect(checkoutItemIds(wrapper)).toBeNull()

    // 再次点击去结算应立即重新打开
    await wrapper.get('[data-testid="cart-checkout"]').trigger('click')
    await flushPromises()
    expect(checkoutItemIds(wrapper)).toEqual(['11', '12'])
  })

  it('select-all picks only the available items', async () => {
    const wrapper = mount(CartPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="cart-select-all"]').trigger('change')

    expect(wrapper.get('[data-testid="cart-selected-count"]').text()).toContain('3')
    // 失效的 13 不在其中
    await wrapper.get('[data-testid="cart-checkout"]').trigger('click')
    expect(checkoutItemIds(wrapper)).toEqual(['11', '12'])
  })

  it('removes a row through the api', async () => {
    const wrapper = mount(CartPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="cart-remove-12"]').trigger('click')
    await flushPromises()

    expect(cartApi.removeCartItems).toHaveBeenCalledWith(['12'], expect.anything())
    expect(wrapper.find('[data-testid="cart-item-12"]').exists()).toBe(false)
  })

  it('shows an error state with retry instead of hanging on the skeleton when loading fails', async () => {
    cartApi.fetchCart.mockRejectedValueOnce(new Error('boom'))
    const wrapper = mount(CartPage, { global })
    await flushPromises()

    // 失败不停在骨架屏：画错误态，给重试入口
    expect(wrapper.find('[data-testid="cart-skeleton"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="cart-load-failed"]').exists()).toBe(true)

    cartApi.fetchCart.mockResolvedValue(threeItems())
    await wrapper.get('[data-testid="cart-retry"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="cart-load-failed"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="cart-item-11"]').exists()).toBe(true)
  })

  it('renders plain empty state without outer bordered container and links back to the market when cart is empty', async () => {
    cartApi.fetchCart.mockResolvedValue([])
    const wrapper = mount(CartPage, { global })
    await flushPromises()

    const empty = wrapper.get('[data-testid="empty-state"]')
    expect(empty.classes()).toContain('ui-empty-state--plain')
    const browseLink = empty.get('[data-testid="cart-empty-browse"]')
    expect(browseLink.element.tagName).toBe('A')
    expect(browseLink.attributes('href')).toBe('/market')
  })

  it('links merchant headers and product thumbnails/titles while falling back to plain text for null IDs', async () => {
    const wrapper = mount(CartPage, { global })
    await flushPromises()

    const merchantLink = wrapper.get('[data-testid="cart-merchant-link-41"]')
    expect(merchantLink.element.tagName).toBe('A')
    expect(merchantLink.attributes('href')).toBe('/market/shops/41')
    expect(merchantLink.text()).toContain('周边小铺')

    const thumbLink = wrapper.get('[data-testid="cart-item-thumb-link-11"]')
    expect(thumbLink.element.tagName).toBe('A')
    expect(thumbLink.attributes('href')).toBe('/market/31')

    const titleLink = wrapper.get('[data-testid="cart-item-title-link-11"]')
    expect(titleLink.element.tagName).toBe('A')
    expect(titleLink.attributes('href')).toBe('/market/31')
    expect(titleLink.text()).toBe('亚克力立牌')

    // 失效分组与空 productId 条目降级为纯文本，不渲染坏链接
    const unavailableGroup = wrapper.get('[data-testid="cart-group-unavailable"]')
    expect(unavailableGroup.find('header a').exists()).toBe(false)
    expect(wrapper.find('[data-testid="cart-item-thumb-link-13"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="cart-item-title-link-13"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="cart-item-13"]').find('a').exists()).toBe(false)
  })

  it('clears all unavailable items in one batch request and disables the button while an unavailable item is busy', async () => {
    const unavailableTwo = item({
      itemId: '14',
      skuId: '24',
      productId: null,
      productTitle: '已删除商品',
      skuName: null,
      priceAmount: null,
      pricePoints: null,
      merchantId: null,
      merchantName: null,
      available: false,
      unavailableReason: '商品已删除'
    })
    cartApi.fetchCart.mockResolvedValue([...threeItems(), unavailableTwo])

    const singleRemoving = Promise.withResolvers<void>()
    cartApi.removeCartItems.mockReturnValueOnce(singleRemoving.promise)

    const wrapper = mount(CartPage, { global })
    await flushPromises()

    const clearButton = wrapper.get('[data-testid="cart-clear-unavailable"]')
    expect(clearButton.attributes('disabled')).toBeUndefined()

    // 单个失效条目正在删除时，批量清理按钮保持禁用避免重叠请求
    await wrapper.get('[data-testid="cart-remove-13"]').trigger('click')
    expect(clearButton.attributes('disabled')).toBeDefined()
    singleRemoving.resolve(undefined)
    await flushPromises()

    expect(wrapper.find('[data-testid="cart-item-13"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="cart-clear-unavailable"]').attributes('disabled')).toBeUndefined()

    // 重载两条失效商品后一键清理，单次请求传出全部失效 itemId
    cartApi.fetchCart.mockResolvedValue([
      item(),
      item({
        itemId: '13', skuId: '23', productId: null, productTitle: null, skuName: null,
        priceAmount: null, pricePoints: null, merchantId: null, merchantName: null,
        available: false, unavailableReason: '商品已下架'
      }),
      unavailableTwo
    ])
    const wrapper2 = mount(CartPage, { global })
    await flushPromises()

    await wrapper2.get('[data-testid="cart-clear-unavailable"]').trigger('click')
    await flushPromises()

    expect(cartApi.removeCartItems).toHaveBeenLastCalledWith(['13', '14'], expect.anything())
    expect(wrapper2.find('[data-testid="cart-group-unavailable"]').exists()).toBe(false)
    expect(wrapper2.find('[data-testid="cart-item-11"]').exists()).toBe(true)
  })
})
