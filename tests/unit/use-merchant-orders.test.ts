/**
 * 商户订单列表的页面状态。
 *
 * 钉住三件事：换筛选回到第一页、发货就地替换那一行（不重拉、不收起展开的卡片）、
 * 以及首屏判据用 loaded 而不是 pending（SSR 阶段 onMounted 没执行、pending 仍是 false，
 * 用 pending 判会让首屏直接渲染成「还没有订单」）。
 */
import { useMerchantOrders } from '../../app/composables/commerce/useMerchantOrders'
import type { MerchantOrder, MerchantOrderPage } from '../../app/features/commerce/api/merchantOrder'
import type { Order, OrderStatus } from '../../app/features/commerce/model/order'
import { effectScope } from 'vue'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'

function order(id: string, status: OrderStatus = 'PAID'): Order {
  return {
    id,
    orderNo: `EU${id}`,
    buyerUserId: '7',
    merchantId: '11',
    merchantName: '夜流的小铺', merchantAvatarUrl: null,
    status,
    paymentMethod: 'BALANCE',
    totalAmount: '39.90',
    totalPoints: 0,
    shippingAmount: '0',
    shippingPoints: 0,
    discountAmount: '0',
    paidAt: '2026-09-22T08:05:00Z',
    cancelledAt: null,
    cancelReason: null,
    createdAt: '2026-09-22T08:00:00Z',
    lines: [],
    shipment: {
      receiverName: '阿绫',
      receiverPhone: '13800000000',
      province: '浙江省',
      city: '杭州市',
      district: '西湖区',
      detail: '文三路 100 号',
      postalCode: null,
      carrier: null,
      trackingNo: null,
      shippedAt: null,
      merchantNote: null,
      confirmedAt: null
    }
  }
}

function pageOf(orders: MerchantOrder[]): MerchantOrderPage {
  return { content: orders, totalElements: orders.length, totalPages: 2, number: 0, size: 20 }
}

describe('useMerchantOrders', () => {
  it('keeps the newest filter and ignores a late list from the previous filter', async () => {
    const scope = effectScope()
    let release!: (page: MerchantOrderPage) => void
    const stale = new Promise<MerchantOrderPage>((resolve) => { release = resolve })
    const state = scope.run(() => useMerchantOrders({ loader: async ({ status }) => status === 'SHIPPED'
      ? pageOf([{ order: order('2', 'SHIPPED'), buyerName: 'Current' }])
      : stale }))!
    try {
      const first = state.refresh()
      await state.filterBy('SHIPPED')
      release(pageOf([{ order: order('1'), buyerName: 'Old' }]))
      await first
      expect(state.orders.value.map(item => item.order.id)).toEqual(['2'])
    } finally { scope.stop() }
  })

  it('clears private addresses immediately and discards shipping from a previous session', async () => {
    const scope = effectScope()
    let release!: (value: Order) => void
    const stale = new Promise<Order>((resolve) => { release = resolve })
    const state = scope.run(() => useMerchantOrders({
      loader: async () => pageOf([{ order: order('1'), buyerName: 'Private' }]), shipper: () => stale
    }))!
    try {
      await state.refresh()
      const shipping = state.shipOrder('1', { carrier: 'Test', trackingNo: 'TEST' })
      useAuthSession().invalidateSession()
      expect(state.orders.value).toEqual([])
      release(order('1', 'SHIPPED'))
      expect(await shipping).toBeNull()
      expect(state.busyId.value).toBeNull()
      expect(state.orders.value).toEqual([])
    } finally { scope.stop() }
  })

  it('catches list failures and allows retry without claiming the list is empty', async () => {
    const scope = effectScope()
    let offline = true
    const state = scope.run(() => useMerchantOrders({ loader: async () => {
      if (offline) throw new Error('offline')
      return pageOf([{ order: order('1'), buyerName: null }])
    } }))!
    try {
      await state.refresh()
      expect(state.loadFailed.value).toBe(true)
      expect(state.loaded.value).toBe(false)
      offline = false
      await state.refresh()
      expect(state.loadFailed.value).toBe(false)
      expect(state.orders.value).toHaveLength(1)
    } finally { scope.stop() }
  })

  it('starts unloaded so the first paint shows a skeleton, not an empty state', () => {
    const merchantOrders = useMerchantOrders({ loader: async () => pageOf([]) })

    expect(merchantOrders.loaded.value).toBe(false)
    expect(merchantOrders.pending.value).toBe(false)
  })

  it('passes the status filter through and resets to the first page', async () => {
    const seen: Array<{ status?: OrderStatus | null, page: number }> = []
    const merchantOrders = useMerchantOrders({
      loader: async (params) => {
        seen.push({ status: params.status, page: params.page })
        return pageOf([{ order: order('42'), buyerName: '阿绫' }])
      }
    })

    await merchantOrders.goToPage(2)
    await merchantOrders.filterBy('SHIPPED')

    // 换筛选后留在第 3 页大概率是空的，所以回到第一页
    expect(seen).toEqual([{ status: null, page: 2 }, { status: 'SHIPPED', page: 1 }])
    expect(merchantOrders.page.value).toBe(1)
    expect(merchantOrders.loaded.value).toBe(true)
  })

  it('replaces the shipped row in place instead of reloading the list', async () => {
    const merchantOrders = useMerchantOrders({
      loader: async () => pageOf([
        { order: order('42'), buyerName: '阿绫' },
        { order: order('43'), buyerName: '赫星' }
      ]),
      shipper: async orderId => ({
        ...order(orderId, 'SHIPPED'),
        shipment: { ...order(orderId).shipment!, carrier: '顺丰速运', trackingNo: 'SF1', shippedAt: '2026-09-22T09:00:00Z' }
      })
    })
    await merchantOrders.refresh()

    await merchantOrders.shipOrder('42', { carrier: '顺丰速运', trackingNo: 'SF1' })

    expect(merchantOrders.orders.value[0]?.order.status).toBe('SHIPPED')
    expect(merchantOrders.orders.value[0]?.order.shipment?.trackingNo).toBe('SF1')
    // 买家名不该因为发货而丢掉
    expect(merchantOrders.orders.value[0]?.buyerName).toBe('阿绫')
    // 另一单原样不动
    expect(merchantOrders.orders.value[1]?.order.status).toBe('PAID')
  })

  it('locks only the row being shipped', async () => {
    let release: (() => void) | null = null
    const merchantOrders = useMerchantOrders({
      loader: async () => pageOf([{ order: order('42'), buyerName: '阿绫' }]),
      shipper: async (orderId) => {
        await new Promise<void>((resolve) => { release = resolve })
        return order(orderId, 'SHIPPED')
      }
    })
    await merchantOrders.refresh()

    const shipping = merchantOrders.shipOrder('42', { carrier: '顺丰速运', trackingNo: 'SF1' })
    expect(merchantOrders.busyId.value).toBe('42')
    // 整张表不该跟着转成加载态
    expect(merchantOrders.pending.value).toBe(false)

    release!()
    await shipping
    expect(merchantOrders.busyId.value).toBeNull()
  })

  it('refuses to page outside the known range', async () => {
    let calls = 0
    const merchantOrders = useMerchantOrders({
      loader: async () => { calls += 1; return pageOf([{ order: order('42'), buyerName: null }]) }
    })
    await merchantOrders.refresh()

    await merchantOrders.goToPage(0)
    await merchantOrders.goToPage(99)

    expect(calls).toBe(1)
    expect(merchantOrders.page.value).toBe(1)
  })
})
