/**
 * 购物车页的状态机。
 *
 * 钉住四件事：按商户分组（失效条目沉底成组）、失效条目不可勾选、
 * 合计只算选中的可售条目（金额走精确字符串求和）、改数量就地替换不动选中态。
 */
import { effectScope } from 'vue'
import { useCart, type UseCartOptions } from '../../app/composables/commerce/useCart'
import type { CartItem } from '../../app/features/commerce/model/cart'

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

describe('useCart', () => {
  let scope: ReturnType<typeof effectScope>
  beforeEach(() => { scope = effectScope() })
  afterEach(() => scope.stop())

  function setup(options: UseCartOptions) {
    return scope.run(() => useCart(options))!
  }

  it('groups items by merchant with unavailable ones in a trailing group', async () => {
    const cart = setup({
      loader: async () => [
        item({ itemId: '11' }),
        item({ itemId: '12', merchantId: '42', merchantName: '另一家' }),
        item({
          itemId: '13', productId: null, productTitle: null, skuName: null,
          priceAmount: null, merchantId: null, merchantName: null,
          available: false, unavailableReason: '商品已下架'
        })
      ]
    })

    await cart.refresh()

    expect(cart.groups.value.map((group) => group.merchantId)).toEqual(['41', '42', ''])
    expect(cart.groups.value[2]?.items[0]?.unavailableReason).toBe('商品已下架')
  })

  it('refuses to select unavailable items and select-all skips them', async () => {
    const cart = setup({
      loader: async () => [
        item({ itemId: '11' }),
        item({ itemId: '13', available: false, productTitle: null, merchantId: null, merchantName: null, unavailableReason: '已下架' })
      ]
    })
    await cart.refresh()

    cart.toggle(cart.items.value[1]!)
    expect(cart.selectedIds.value.size).toBe(0)

    cart.toggleAll()
    expect([...cart.selectedIds.value]).toEqual(['11'])
    expect(cart.allSelected.value).toBe(true)
  })

  it('totals only the selected available items, with exact decimal math', async () => {
    const cart = setup({
      loader: async () => [
        item({ itemId: '11', priceAmount: '39.90', pricePoints: 300, quantity: 2 }),
        item({ itemId: '12', priceAmount: '10.10', pricePoints: null, quantity: 1 })
      ]
    })
    await cart.refresh()

    cart.toggle(cart.items.value[0]!)
    // 39.90 × 2 = 79.80：浮点算是 79.79…，这里必须是精确字符串
    expect(cart.totalAmount.value).toBe('79.80')
    expect(cart.totalPoints.value).toBe(600)
    expect(cart.selectedCount.value).toBe(2)

    cart.toggle(cart.items.value[1]!)
    expect(cart.totalAmount.value).toBe('89.90')
    expect(cart.selectedCount.value).toBe(3)
  })

  it('replaces the item in place on quantity change and keeps its selection', async () => {
    const cart = setup({
      loader: async () => [item({ itemId: '11', quantity: 2 })],
      quantityChanger: async (_itemId, quantity) => item({ itemId: '11', quantity })
    })
    await cart.refresh()
    cart.toggle(cart.items.value[0]!)

    await cart.changeQuantity(cart.items.value[0]!, 5)

    expect(cart.items.value[0]?.quantity).toBe(5)
    expect(cart.selectedIds.value.has('11')).toBe(true)
    expect(cart.selectedCount.value).toBe(5)
  })

  it('removes items and drops them from the selection', async () => {
    const removed: string[][] = []
    const cart = setup({
      loader: async () => [item({ itemId: '11' }), item({ itemId: '12' })],
      remover: async (ids) => { removed.push(ids) }
    })
    await cart.refresh()
    cart.toggleAll()

    await cart.remove(['11'])

    expect(removed).toEqual([['11']])
    expect(cart.items.value.map((entry) => entry.itemId)).toEqual(['12'])
    expect([...cart.selectedIds.value]).toEqual(['12'])
  })

  it('prunes selections that disappeared or became unavailable after a reload', async () => {
    let list = [item({ itemId: '11' }), item({ itemId: '12' })]
    const cart = setup({ loader: async () => list })
    await cart.refresh()
    cart.toggleAll()
    expect(cart.selectedIds.value.size).toBe(2)

    // 重载后 11 失效、12 消失：选中态里一个都不能留，否则结算会带上后端必然拒绝的 id
    list = [item({ itemId: '11', available: false, unavailableReason: '已下架' })]
    await cart.refresh()

    expect(cart.selectedIds.value.size).toBe(0)
    expect(cart.canCheckout.value).toBe(false)
  })

  it('marks the load as failed instead of hanging forever, and recovers on retry', async () => {
    let fail = true
    const cart = setup({
      loader: async () => {
        if (fail) throw new Error('boom')
        return [item()]
      }
    })

    await cart.refresh()
    expect(cart.failed.value).toBe(true)
    expect(cart.loaded.value).toBe(false)

    fail = false
    await cart.refresh()
    expect(cart.failed.value).toBe(false)
    expect(cart.loaded.value).toBe(true)
    expect(cart.items.value).toHaveLength(1)
  })
})
