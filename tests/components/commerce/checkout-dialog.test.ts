import { apiProblem } from '../../fixtures/api-problem'
import { paymentForm } from '../../fixtures/payment-form'
/**
 * 确认订单弹窗。
 *
 * 钉住：左栏核对商品与地址（手机号打码）、右栏的支付方式写明可用与否的原因、
 * 行小计与底栏实付随付法与数量变化（行小计只写实际要付的那种价，余额没取到时也不跳）、
 * 立即购买能在弹窗里换规格改数量、被拦下时说清原因、提交后下单 + 支付 + 去订单页；
 * 每张单的金额拆分（商品、满减、运费、还差多少包邮）照后端报价写，报价失败写出原因并可重试。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { navigateTo, resetNuxtImportMocks } from '#imports'
import CheckoutDialog from '../../../app/components/commerce/checkout/CheckoutDialog.vue'
import type { CheckoutSource } from '../../../app/composables/commerce/useCheckout'
import type { QuoteInput } from '../../../app/features/commerce/api/order'
import { groupsFromCart, groupsFromProduct, type OrderQuote } from '../../../app/features/commerce/model/checkout'
import type { Order } from '../../../app/features/commerce/model/order'
import { ApiError } from '../../../app/services/http'
import { quoteForGroup } from '../../fixtures/checkout-quotes'
import type { StorefrontProduct } from '../../../app/features/commerce/model/storefront'

const profileState = vi.hoisted(() => ({
  profile: { value: null as { balance?: string; points?: number } | null },
  refresh: vi.fn()
}))
vi.mock('../../../app/composables/user/useCurrentUserProfile', () => ({
  useCurrentUserProfile: () => profileState
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const orderApi = vi.hoisted(() => ({
  submitConfirmedCheckout: vi.fn(),
  payOrder: vi.fn(),
  payOrdersBatch: vi.fn(),
  quoteOrders: vi.fn(),
  isOrderAlreadyPaidError: () => false,
  isPriceChangedError: () => false
}))
vi.mock('../../../app/features/commerce/api/order', () => orderApi)

const paymentChannelsApi = vi.hoisted(() => ({ fetchPaymentChannels: vi.fn() }))
vi.mock('../../../app/features/commerce/api/paymentChannels', () => paymentChannelsApi)

const paymentSubmitApi = vi.hoisted(() => ({ submitPaymentForm: vi.fn() }))
vi.mock('../../../app/features/commerce/api/paymentSubmit', () => paymentSubmitApi)

const addressApi = vi.hoisted(() => ({ fetchMyAddresses: vi.fn(), createAddress: vi.fn() }))
vi.mock('../../../app/features/commerce/api/shippingAddress', () => addressApi)

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

function product(overrides: Partial<StorefrontProduct> = {}): StorefrontProduct {
  return {
    id: '100', categoryId: null, title: '辐射小马国 小皮手办', subtitle: null, description: null,
    coverUrl: 'https://cdn.example.com/cover.png', videoUrl: null, imageUrls: [], attributes: [], originalPoints: null, originalAmount: null, skuCount: 2,
    listedAt: null, merchantId: '41', merchantName: '夜流的小铺', merchantAvatarUrl: null, minPriceAmount: '30.00', minPricePoints: 300, soldOut: false,
    productDiscount: null,
    skus: [
      { regularPriceAmount: '30.00', regularPricePoints: 300, id: 's1', skuCode: null, displayName: '标准款', imageUrl: null, priceAmount: '30.00', pricePoints: 300,
        originalAmount: null, stockQuantity: 5, position: 0, active: true, acceptsMoney: true, acceptsPoints: true },
      { regularPriceAmount: '45.00', regularPricePoints: null, id: 's2', skuCode: null, displayName: '限定款', imageUrl: null, priceAmount: '45.00', pricePoints: null,
        originalAmount: null, stockQuantity: 2, position: 1, active: true, acceptsMoney: true, acceptsPoints: false }
    ],
    ...overrides
  }
}

function order(id: string): Order & { cashPayable: boolean; pointsPayable: boolean } {
  return {
    cashPayable: true, pointsPayable: false,
    id, orderNo: `EU${id}`, buyerUserId: '7', merchantId: '41', merchantName: '夜流的小铺', merchantAvatarUrl: null, status: 'PENDING_PAYMENT',
    paymentMethod: null, totalAmount: '30.00', totalPoints: 0, shippingAmount: '0', shippingPoints: 0, discountAmount: '0', paidAt: null, cancelledAt: null, cancelReason: null,
    createdAt: '2026-09-24T08:00:00Z', shipment: null,
    lines: [{ id: '1001', productId: '100', skuId: 's1', productTitle: '手办', skuName: '标准款', unitPriceAmount: '30.00',
      unitPricePoints: 300, quantity: 1, lineTotalAmount: '30.00', lineTotalPoints: 300 }]
  }
}

const ADDRESS = {
  id: 'a1', receiverName: '阿绫', receiverPhone: '18112346959', province: '浙江省', city: '杭州市',
  district: '西湖区', detail: '文三路 100 号', postalCode: null, defaultAddress: true
}

/** 后端报价的替身：照这次结算的条目按行定价；运费满减由用例经 charges 给。 */
let currentSource: CheckoutSource | null = null
let charges: Partial<OrderQuote> = {}

function quotesFor(input: QuoteInput): OrderQuote[] {
  const source = currentSource!
  const groups = source.kind === 'direct'
    ? groupsFromProduct(source.product, input.items![0]!.skuId, input.items![0]!.quantity)
    : groupsFromCart(source.items.filter((item) => input.cartItemIds!.includes(item.itemId)))
  return groups.map((group) => quoteForGroup(group, charges))
}

async function open(source: CheckoutSource) {
  currentSource = source
  const wrapper = mount(CheckoutDialog, { props: { source }, global })
  await flushPromises()
  return wrapper
}

/** 改数量、换规格之后：等防抖过去、新报价回来。 */
async function requote() {
  await vi.advanceTimersByTimeAsync(300)
  await flushPromises()
}

describe('CheckoutDialog', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    profileState.profile = ref({ balance: '100.00', points: 1000 })
    profileState.refresh.mockReset().mockResolvedValue(null)
    orderApi.submitConfirmedCheckout.mockReset().mockResolvedValue([order('9001')])
    orderApi.payOrder.mockReset().mockResolvedValue({ order: order('9001'), payment: null })
    orderApi.payOrdersBatch.mockReset().mockResolvedValue({
      groupId: '7001', outTradeNo: 'PG7001', totalAmount: '79.80',
      orderIds: ['9001', '9002'], orders: [order('9001'), order('9002')],
      payment: paymentForm(), launchUrl: null
    })
    orderApi.quoteOrders.mockReset().mockImplementation(async (input: QuoteInput) => quotesFor(input))
    paymentChannelsApi.fetchPaymentChannels.mockReset().mockResolvedValue(['ALIPAY', 'WECHAT'])
    paymentSubmitApi.submitPaymentForm.mockReset()
    charges = {}
    // 只假 setTimeout：报价的防抖靠它；flushPromises 用的 setImmediate 照常走
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    addressApi.fetchMyAddresses.mockReset().mockResolvedValue([ADDRESS])
    addressApi.createAddress.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('stays closed without a source', () => {
    const wrapper = mount(CheckoutDialog, { props: { source: null }, global })
    expect(wrapper.find('[data-testid="checkout-dialog"]').exists()).toBe(false)
  })

  it('lays out what is bought, where it goes and how it is paid', async () => {
    const wrapper = await open({ kind: 'direct', product: product(), skuId: 's1', quantity: 2 })

    expect(wrapper.get('[data-testid="checkout-line-s1"]').text()).toContain('辐射小马国 小皮手办')
    // 双价商品：单价把两种价都列出来，小计只写所选付法要付的那种
    expect(wrapper.get('[data-testid="checkout-line-s1"]').text()).toContain('单价 ¥30.00 或 300 积分')
    expect(wrapper.get('[data-testid="checkout-line-total-s1"]').text()).toBe('¥60.00')
    // 确认订单只需认出是哪个地址：手机号打码
    expect(wrapper.get('[data-testid="checkout-address-selected"]').text()).toContain('阿绫 181****6959')
    expect(wrapper.get('[data-testid="checkout-pay-balance-detail"]').text()).toBe('可用余额 ¥100.00')
    expect(wrapper.get('[data-testid="checkout-pay-points-detail"]').text()).toBe('可用 1000 积分')
    expect(wrapper.get('[data-testid="checkout-payable"]').text()).toBe('¥60.00')
    expect(wrapper.get('[data-testid="checkout-submit"]').attributes('disabled')).toBeUndefined()
  })

  it('follows the chosen payment method and the quantity in the total', async () => {
    const wrapper = await open({ kind: 'direct', product: product(), skuId: 's1', quantity: 1 })

    await wrapper.get('[data-testid="checkout-pay-points"] md-radio').trigger('change')
    expect(wrapper.get('[data-testid="checkout-line-total-s1"]').text()).toBe('300 积分')
    expect(wrapper.get('[data-testid="checkout-payable"]').text()).toBe('300 积分')

    await wrapper.get('[data-testid="checkout-quantity-plus"]').trigger('click')
    expect(wrapper.get('[data-testid="checkout-quantity"]').text()).toBe('2')
    expect(wrapper.get('[data-testid="checkout-line-total-s1"]').text()).toBe('600 积分')
    // 新报价回来之前不给合计、不能提交
    expect(wrapper.get('[data-testid="checkout-payable"]').text()).toBe('计算中…')
    expect(wrapper.get('[data-testid="checkout-submit"]').attributes('disabled')).toBeDefined()
    await requote()
    expect(wrapper.get('[data-testid="checkout-payable"]').text()).toBe('600 积分')
  })

  it('shows the line total in the currency it will settle in while the wallet is still loading', async () => {
    let settle!: () => void
    profileState.refresh.mockReturnValue(new Promise<void>((resolve) => { settle = resolve }))
    const wrapper = await open({ kind: 'direct', product: product(), skuId: 's1', quantity: 1 })

    // 付法未定：实付先空着，行小计已按现金类付法写好——余额取回后数字不跳
    expect(wrapper.get('[data-testid="checkout-payable"]').text()).toBe('—')
    expect(wrapper.get('[data-testid="checkout-line-total-s1"]').text()).toBe('¥30.00')

    settle()
    await flushPromises()
    expect(wrapper.get('[data-testid="checkout-line-total-s1"]').text()).toBe('¥30.00')
    expect(wrapper.get('[data-testid="checkout-payable"]').text()).toBe('¥30.00')
  })

  it('switches the variant inside the dialog and drops a method the new variant does not take', async () => {
    const wrapper = await open({ kind: 'direct', product: product(), skuId: 's1', quantity: 1 })
    await wrapper.get('[data-testid="checkout-pay-points"] md-radio').trigger('change')

    await wrapper.get('[data-testid="checkout-sku-s2"]').trigger('click')
    await requote()

    expect(wrapper.get('[data-testid="checkout-line-s2"]').text()).toContain('限定款')
    // 限定款不收积分：积分支付置灰并写明原因，选中项退回余额
    expect(wrapper.get('[data-testid="checkout-pay-points-detail"]').text()).toBe('所选商品不支持这种方式')
    expect(wrapper.get('[data-testid="checkout-pay-points"] md-radio').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="checkout-payable"]').text()).toBe('¥45.00')
  })

  it('explains a short balance instead of hiding the wallet', async () => {
    profileState.profile = ref({ balance: '10.00', points: 0 })
    const wrapper = await open({ kind: 'direct', product: product(), skuId: 's2', quantity: 1 })

    expect(wrapper.get('[data-testid="checkout-pay-balance-detail"]').text()).toBe('余额不足，可用 ¥10.00')
    expect(wrapper.get('[data-testid="checkout-pay-balance"] md-radio').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="checkout-pay-cash"] md-radio').attributes('checked')).toBeDefined()
  })

  it('says why it cannot submit when there is no shipping address', async () => {
    addressApi.fetchMyAddresses.mockResolvedValue([])
    const wrapper = await open({ kind: 'direct', product: product(), skuId: 's1', quantity: 1 })

    expect(wrapper.get('[data-testid="checkout-blockers"]').text()).toContain('请先添加收货地址')
    expect(wrapper.get('[data-testid="checkout-address-manage"]').attributes('href')).toBe('/account/addresses')
    expect(wrapper.get('[data-testid="checkout-submit"]').attributes('disabled')).toBeDefined()
  })

  it('places the order, pays it and opens it', async () => {
    const wrapper = await open({ kind: 'direct', product: product(), skuId: 's1', quantity: 1 })

    await wrapper.get('[data-testid="checkout-submit"]').trigger('click')
    await flushPromises()

    expect(orderApi.submitConfirmedCheckout).toHaveBeenCalledWith(
      expect.objectContaining({ items: [{ skuId: 's1', quantity: 1 }], addressId: 'a1' }), expect.anything())
    expect(orderApi.payOrder).toHaveBeenCalledWith('9001', 'BALANCE', expect.anything())
    expect(navigateTo).toHaveBeenCalledWith('/account/orders/9001')
  })

  it('lists cart items per shop with the address but without a stepper, and closes on cancel', async () => {
    const wrapper = await open({
      kind: 'cart',
      items: [{
        itemId: '11', skuId: '21', productId: '31', productTitle: '亚克力立牌', coverUrl: null, skuName: '标准款',
        priceAmount: '39.90', pricePoints: null, quantity: 2, merchantId: '41', merchantName: '夜流的小铺', merchantAvatarUrl: null,
        available: true, unavailableReason: null
      }]
    })

    // 每一单都要送货，购物车结算同样先核对地址；购物车来的数量在购物车里改
    expect(wrapper.find('[data-testid="checkout-address"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="checkout-quantity"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="checkout-line-11"]').text()).toContain('× 2')
    expect(wrapper.get('[data-testid="checkout-payable"]').text()).toBe('¥79.80')

    await wrapper.get('[data-testid="checkout-cancel"]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('breaks each order into goods, discount and shipping as quoted, with how much more ships free', async () => {
    charges = { discountAmount: '5.00', shippingAmount: '8.00', freeShippingOverAmount: '99.00' }
    const wrapper = await open({ kind: 'direct', product: product(), skuId: 's1', quantity: 2 })

    expect(wrapper.get('[data-testid="checkout-summary-discount"]').text()).toBe('−¥5.00')
    expect(wrapper.get('[data-testid="checkout-summary-shipping"]').text()).toBe('¥8.00')
    // 60 − 5 = 55，满 99 包邮还差 44
    expect(wrapper.get('[data-testid="checkout-summary-gap"]').text()).toBe('再买 ¥44.00 即可包邮')
    expect(wrapper.get('[data-testid="checkout-summary-subtotal"]').text()).toBe('¥63.00')
    expect(wrapper.get('[data-testid="checkout-payable"]').text()).toBe('¥63.00')
  })

  it('says why the order cannot be priced and lets the buyer try again', async () => {
    orderApi.quoteOrders.mockRejectedValueOnce(new ApiError(409, '「辐射小马国 小皮手办」库存不足', 'commerce.order.stock_insufficient', apiProblem(409, 'commerce.order.stock_insufficient', '「辐射小马国 小皮手办」库存不足')))
    const wrapper = await open({ kind: 'direct', product: product(), skuId: 's1', quantity: 1 })

    expect(wrapper.get('[data-testid="checkout-blockers"]').text()).toContain('「辐射小马国 小皮手办」库存不足')
    expect(wrapper.get('[data-testid="checkout-submit"]').attributes('disabled')).toBeDefined()

    await wrapper.get('[data-testid="checkout-quote-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="checkout-blockers"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="checkout-payable"]').text()).toBe('¥30.00')
  })

  it('lets the buyer pick an online channel and pay multiple seller orders together via pay/batch', async () => {
    profileState.profile = ref({ balance: '0.00', points: 0 })
    orderApi.submitConfirmedCheckout.mockResolvedValue([order('9001'), order('9002')])
    const wrapper = await open({
      kind: 'cart',
      items: [
        {
          itemId: '11', skuId: '21', productId: '31', productTitle: '亚克力立牌', coverUrl: null, skuName: '标准款',
          priceAmount: '39.90', pricePoints: null, quantity: 1, merchantId: '41', merchantName: '夜流的小铺', merchantAvatarUrl: null,
          available: true, unavailableReason: null
        },
        {
          itemId: '12', skuId: '22', productId: '32', productTitle: '徽章套装', coverUrl: null, skuName: '限定款',
          priceAmount: '39.90', pricePoints: null, quantity: 1, merchantId: '42', merchantName: '星尘杂货铺', merchantAvatarUrl: null,
          available: true, unavailableReason: null
        }
      ]
    })

    expect(wrapper.find('[data-testid="payment-channel-alipay"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="checkout-combined-hint"]').text()).toContain('2')
    expect(wrapper.get('[data-testid="checkout-submit"]').text()).toBe('合并支付')

    await wrapper.get('[data-testid="payment-channel-wechat"]').trigger('change')
    await wrapper.get('[data-testid="checkout-submit"]').trigger('click')
    await flushPromises()

    expect(orderApi.payOrdersBatch).toHaveBeenCalledWith(['9001', '9002'], expect.objectContaining({ channel: 'WECHAT' }))
    expect(paymentSubmitApi.submitPaymentForm).toHaveBeenCalledWith(paymentForm())
  })

  async function fillInlineAddress(wrapper: ReturnType<typeof mount>) {
    const setField = async (testId: string, value: string) => {
      const field = wrapper.get(`[data-testid="${testId}"]`)
      ;(field.element as HTMLElement & { value: string }).value = value
      await field.trigger('input')
    }
    await setField('checkout-address-receiver-name', '暮光闪闪')
    await setField('checkout-address-receiver-phone', '13900001234')
    await setField('checkout-address-province', '上海市')
    await setField('checkout-address-city', '上海市')
    await setField('checkout-address-detail', '南京西路 88 号')
  }

  it('creates a first shipping address inline from empty state, selects it, and enables submit without re-quoting', async () => {
    addressApi.fetchMyAddresses.mockResolvedValue([])
    const created = {
      id: 'a-new', receiverName: '暮光闪闪', receiverPhone: '13900001234', province: '上海市', city: '上海市',
      district: null, detail: '南京西路 88 号', postalCode: null, defaultAddress: true
    }
    addressApi.createAddress.mockResolvedValue(created)
    const wrapper = await open({ kind: 'direct', product: product(), skuId: 's1', quantity: 2 })
    await wrapper.get('[data-testid="checkout-pay-points"] md-radio').trigger('change')
    expect(orderApi.quoteOrders).toHaveBeenCalledTimes(1)

    await wrapper.get('[data-testid="checkout-address-add"]').trigger('click')
    expect(wrapper.find('[data-testid="checkout-address-subview"]').exists()).toBe(true)
    // First address defaults makeDefault to true
    expect(wrapper.get('[data-testid="checkout-address-make-default"]').attributes('checked')).toBeDefined()

    await fillInlineAddress(wrapper)
    await wrapper.get('#checkout-address-form').trigger('submit')
    await flushPromises()

    expect(addressApi.createAddress).toHaveBeenCalledWith(
      expect.objectContaining({
        receiverName: '暮光闪闪',
        receiverPhone: '13900001234',
        province: '上海市',
        city: '上海市',
        detail: '南京西路 88 号',
        makeDefault: true
      }),
      expect.anything()
    )
    expect(wrapper.find('[data-testid="checkout-address-subview"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="checkout-address-selected"]').text()).toContain('暮光闪闪 139****1234')
    expect(wrapper.find('[data-testid="checkout-blockers"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="checkout-submit"]').attributes('disabled')).toBeUndefined()
    // Preserves Direct Buy quantity and payment method without re-quoting
    expect(wrapper.get('[data-testid="checkout-quantity"]').text()).toBe('2')
    expect(wrapper.get('[data-testid="checkout-payable"]').text()).toBe('600 积分')
    expect(orderApi.quoteOrders).toHaveBeenCalledTimes(1)
  })

  it('shows Add address in the header with 1 existing address and defaults makeDefault to false', async () => {
    const wrapper = await open({ kind: 'direct', product: product(), skuId: 's1', quantity: 1 })
    expect(wrapper.find('[data-testid="checkout-address-toggle"]').exists()).toBe(false)
    const addBtn = wrapper.get('[data-testid="checkout-address-add"]')
    expect(addBtn.attributes('disabled')).toBeUndefined()

    await addBtn.trigger('click')
    expect(wrapper.find('[data-testid="checkout-address-subview"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="checkout-address-make-default"]').attributes('checked')).toBeUndefined()
  })

  it('disables Add address at the 20-address cap while keeping Manage addresses accessible', async () => {
    const twenty = Array.from({ length: 20 }, (_, i) => ({
      ...ADDRESS, id: `a${i + 1}`, defaultAddress: i === 0
    }))
    addressApi.fetchMyAddresses.mockResolvedValue(twenty)
    const wrapper = await open({ kind: 'direct', product: product(), skuId: 's1', quantity: 1 })

    expect(wrapper.get('[data-testid="checkout-address-add"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="checkout-address-manage"]').attributes('href')).toBe('/account/addresses')
  })

  it('returns to checkout summary on Escape or backdrop click in address sub-view instead of closing the dialog', async () => {
    const wrapper = await open({ kind: 'direct', product: product(), skuId: 's1', quantity: 1 })
    await wrapper.get('[data-testid="checkout-address-add"]').trigger('click')
    expect(wrapper.find('[data-testid="checkout-address-subview"]').exists()).toBe(true)

    await wrapper.get('[data-testid="checkout-dialog"]').trigger('keydown', { key: 'Escape' })
    await flushPromises()
    expect(wrapper.find('[data-testid="checkout-address-subview"]').exists()).toBe(false)
    expect(wrapper.emitted('close')).toBeUndefined()

    // Backdrop click in sub-view also returns to summary
    await wrapper.get('[data-testid="checkout-address-add"]').trigger('click')
    expect(wrapper.find('[data-testid="checkout-address-subview"]').exists()).toBe(true)
    await wrapper.get('.modal-dialog__scrim').trigger('click')
    expect(wrapper.find('[data-testid="checkout-address-subview"]').exists()).toBe(false)
    expect(wrapper.emitted('close')).toBeUndefined()
  })

  it('prevents duplicate submissions and preserves form values when createAddress fails', async () => {
    let rejectCreate!: (err: unknown) => void
    addressApi.createAddress.mockImplementationOnce(() => new Promise((_, reject) => { rejectCreate = reject }))
    const wrapper = await open({ kind: 'direct', product: product(), skuId: 's1', quantity: 1 })

    await wrapper.get('[data-testid="checkout-address-add"]').trigger('click')
    await fillInlineAddress(wrapper)

    await wrapper.get('#checkout-address-form').trigger('submit')
    await wrapper.get('#checkout-address-form').trigger('submit')
    expect(addressApi.createAddress).toHaveBeenCalledTimes(1)

    rejectCreate(new Error('network error'))
    await flushPromises()

    expect(wrapper.find('[data-testid="checkout-address-subview"]').exists()).toBe(true)
    expect((wrapper.get('[data-testid="checkout-address-receiver-name"]').element as HTMLInputElement).value).toBe('暮光闪闪')
    expect((wrapper.get('[data-testid="checkout-address-detail"]').element as HTMLInputElement).value).toBe('南京西路 88 号')
  })
})
