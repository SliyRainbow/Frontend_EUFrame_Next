import { httpFailure } from '../fixtures/api-problem'
/**
 * 购物车接口的传输契约。
 *
 * 除了方法/路径/请求体，还钉住 id 的字符串化：后端 Long 可能以 JSON number 下来，
 * 进模型前必须过 normalizeId——精度坑不能留到页面里才炸。
 */
import {
  addCartItem,
  changeCartItemQuantity,
  fetchCart,
  removeCartItems
} from '../../app/features/commerce/api/cart'
import { ApiError, type Fetcher } from '../../app/services/http'

/** 线上形状：id 刻意写成 number，验证映射层会字符串化。 */
function cartItemWire(overrides: Record<string, unknown> = {}) {
  return {
    itemId: 11,
    skuId: '21',
    productId: 31,
    productTitle: '亚克力立牌',
    coverUrl: null,
    skuName: '标准款',
    priceAmount: '39.90',
    pricePoints: null,
    quantity: 2,
    merchantId: 41,
    merchantName: '周边小铺',
    available: true,
    unavailableReason: null,
    ...overrides
  }
}

function recordingFetcher<T>(data: T) {
  const calls: Array<{ url: string; options: unknown }> = []
  const fetcher = vi.fn(async (url: string, options: unknown) => {
    calls.push({ url, options })
    return data === undefined ? undefined : { data }
  }) as unknown as Fetcher
  return { calls, fetcher }
}

describe('commerce cart api', () => {
  it('fetchCart GETs the cart and normalizes ids to strings', async () => {
    const { calls, fetcher } = recordingFetcher([cartItemWire()])

    const items = await fetchCart({ fetcher, apiBase: 'http://localhost:8080' })

    expect(calls[0]).toEqual({
      url: '/api/v1/commerce/cart',
      options: { retry: false, baseURL: 'http://localhost:8080', credentials: 'include' }
    })
    expect(items[0]).toMatchObject({ itemId: '11', skuId: '21', productId: '31', merchantId: '41' })
  })

  it('normalizes numeric amounts to decimal strings so money math never sees a number', async () => {
    // 后端 BigDecimal 线上是 JSON number（480.00 下来就是 480）；
    // 不归一的话 multiplyAmount 的 amount.trim 直接炸——结算页就这么崩过
    const { fetcher } = recordingFetcher([cartItemWire({ priceAmount: 39.9 })])

    const items = await fetchCart({ fetcher })

    expect(items[0]!.priceAmount).toBe('39.9')
    expect(typeof items[0]!.priceAmount).toBe('string')
  })

  it('addCartItem POSTs skuId/quantity to the items path', async () => {
    const { calls, fetcher } = recordingFetcher(cartItemWire())

    const item = await addCartItem({ skuId: '21', quantity: 2 }, { fetcher })

    expect(item.itemId).toBe('11')
    expect(calls[0]).toEqual({
      url: '/api/v1/commerce/cart/items',
      options: {
        retry: false,
        method: 'POST',
        body: { skuId: '21', quantity: 2 },
        headers: { 'X-EUFrame-CSRF': '1' },
        credentials: 'include'
      }
    })
  })

  it('changeCartItemQuantity PUTs the quantity to the item path', async () => {
    const { calls, fetcher } = recordingFetcher(cartItemWire({ quantity: 5 }))

    const item = await changeCartItemQuantity('11', 5, { fetcher })

    expect(item.quantity).toBe(5)
    expect(calls[0]).toEqual({
      url: '/api/v1/commerce/cart/items/11',
      options: {
        retry: false,
        method: 'PUT',
        body: { quantity: 5 },
        headers: { 'X-EUFrame-CSRF': '1' },
        credentials: 'include'
      }
    })
  })

  it('removeCartItems issues DELETE with the id set as body', async () => {
    const { calls, fetcher } = recordingFetcher(undefined)

    const result = await removeCartItems(['11', '12'], { fetcher })

    expect(result).toBeUndefined()
    expect(calls[0]).toEqual({
      url: '/api/v1/commerce/cart/items',
      options: {
        retry: false,
        method: 'DELETE',
        body: { itemIds: ['11', '12'] },
        headers: { 'X-EUFrame-CSRF': '1' },
        credentials: 'include'
      }
    })
  })

  it('propagates business errors with code and messageKey intact', async () => {
    const fetcher = vi.fn(async () => (Promise.reject(httpFailure(404, 'commerce.cart.item_not_found', '购物车条目不存在')))) as unknown as Fetcher

    const error = await changeCartItemQuantity('11', 3, { fetcher }).catch((reason: unknown) => reason)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(404)
    expect((error as ApiError).code).toBe('commerce.cart.item_not_found')
  })
})
