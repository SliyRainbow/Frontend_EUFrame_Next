/**
 * 运费、满减、限时折扣接口与店铺优惠的传输契约。
 *
 * 钉住：路径与方法；店主接口不带 merchantId；金额归一成字符串、id 字符串化；没设时为 null（不是错误）；
 * 店铺优惠里没有进行中的满减为 null；商品的限时折扣跟着店面商品映射下来。
 */
import {
  cancelFlashSale,
  cancelSpendDiscount,
  fetchFlashSale,
  fetchShippingPolicy,
  fetchSpendDiscount,
  saveFlashSale,
  saveShippingPolicy,
  saveSpendDiscount
} from '../../app/features/commerce/api/merchant-promotion'
import { fetchShopOffers, mapStorefrontProduct } from '../../app/features/commerce/api/storefront'
import type { Fetcher } from '../../app/services/http'

function recordingFetcher<T>(data: T) {
  const calls: Array<{ url: string; options: { method?: string; body?: unknown } }> = []
  const fetcher = vi.fn(async (url: string, options: { method?: string; body?: unknown }) => {
    calls.push({ url, options })
    return { code: 200, data }
  }) as unknown as Fetcher
  return { calls, fetcher }
}

describe('merchant promotion api', () => {
  it('reads and replaces the shop shipping with amounts as strings', async () => {
    const read = recordingFetcher({ feeAmount: 8, feePoints: 80, freeOverAmount: 99, freeOverPoints: null })
    expect(await fetchShippingPolicy({ fetcher: read.fetcher })).toEqual({
      feeAmount: '8', feePoints: 80, freeOverAmount: '99', freeOverPoints: null
    })
    expect(read.calls[0]?.url).toBe('/api/commerce/merchant/shipping-policy')

    const write = recordingFetcher({ feeAmount: 0, feePoints: 0, freeOverAmount: null, freeOverPoints: null })
    const policy = { feeAmount: '0', feePoints: 0, freeOverAmount: null, freeOverPoints: null }
    await saveShippingPolicy(policy, { fetcher: write.fetcher })
    expect(write.calls[0]).toMatchObject({ url: '/api/commerce/merchant/shipping-policy', options: { method: 'PUT', body: policy } })
  })

  it('reads the spend-and-save offer as null when none is set, and saves or withdraws the whole of it', async () => {
    expect(await fetchSpendDiscount({ fetcher: recordingFetcher(null).fetcher })).toBeNull()

    const discount = { tiers: [{ threshold: '100', discount: '10' }], startsAt: null, endsAt: '2026-10-27T08:00:00Z' }
    const write = recordingFetcher({ tiers: [{ threshold: 100, discount: 10 }], startsAt: null, endsAt: '2026-10-27T08:00:00Z' })
    expect(await saveSpendDiscount(discount, { fetcher: write.fetcher })).toEqual(discount)
    expect(write.calls[0]).toMatchObject({ url: '/api/commerce/merchant/spend-discount', options: { method: 'PUT', body: discount } })

    const remove = recordingFetcher(null)
    await cancelSpendDiscount({ fetcher: remove.fetcher })
    expect(remove.calls[0]).toMatchObject({ url: '/api/commerce/merchant/spend-discount', options: { method: 'DELETE' } })
  })

  it('reads, sets and ends a product flash sale under that product', async () => {
    const read = recordingFetcher({ productId: 31, rate: 0.85, startsAt: '2026-10-20T08:00:00Z', endsAt: '2026-10-27T08:00:00Z' })
    expect(await fetchFlashSale('31', { fetcher: read.fetcher })).toEqual({
      productId: '31', rate: '0.85', startsAt: '2026-10-20T08:00:00Z', endsAt: '2026-10-27T08:00:00Z'
    })
    expect(read.calls[0]?.url).toBe('/api/commerce/merchant/products/31/flash-sale')
    expect(await fetchFlashSale('31', { fetcher: recordingFetcher(null).fetcher })).toBeNull()

    const input = { rate: '0.80', startsAt: '2026-10-20T08:00:00Z', endsAt: '2026-10-27T08:00:00Z' }
    const write = recordingFetcher({ productId: 31, ...input })
    await saveFlashSale('31', input, { fetcher: write.fetcher })
    expect(write.calls[0]).toMatchObject({ url: '/api/commerce/merchant/products/31/flash-sale', options: { method: 'PUT', body: input } })

    const end = recordingFetcher(null)
    await cancelFlashSale('31', { fetcher: end.fetcher })
    expect(end.calls[0]).toMatchObject({ url: '/api/commerce/merchant/products/31/flash-sale', options: { method: 'DELETE' } })
  })
})

describe('storefront promotions', () => {
  it('reads a shop offers with no running spend-and-save as null', async () => {
    const { calls, fetcher } = recordingFetcher({
      shipping: { feeAmount: 8, feePoints: 0, freeOverAmount: 99, freeOverPoints: null },
      spendDiscount: null
    })

    expect(await fetchShopOffers('41', { fetcher })).toEqual({
      shipping: { feeAmount: '8', feePoints: 0, freeOverAmount: '99', freeOverPoints: null },
      spendDiscount: null
    })
    expect(calls[0]?.url).toBe('/api/commerce/storefront/shops/41/offers')
  })

  it('carries the running flash sale of a product, and none from an older server', () => {
    const wire = {
      id: 100, categoryId: null, title: '抱枕', subtitle: null, description: null, coverUrl: null, listedAt: null,
      merchantId: 41, merchantName: null, merchantAvatarUrl: null, minPriceAmount: 31.92, minPricePoints: null,
      originalAmount: 39.9, skuCount: 1, soldOut: false, skus: []
    }

    expect(mapStorefrontProduct({ ...wire, flashSale: { rate: 0.8, endsAt: '2026-10-27T08:00:00Z' } }).flashSale)
      .toEqual({ rate: '0.8', endsAt: '2026-10-27T08:00:00Z' })
    expect(mapStorefrontProduct(wire).flashSale).toBeNull()
  })
})
