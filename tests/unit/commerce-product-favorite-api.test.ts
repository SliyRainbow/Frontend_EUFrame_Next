/**
 * 商品收藏接口的传输契约。
 *
 * 钉住三件事：PUT/DELETE 的幂等语义（而不是 POST /toggle）、
 * 批量查询一次问一页、以及 id 的字符串化——线上可能是 JSON number，
 * 不归一就没法和页面持有的 id 直接比较。
 */
import {
  favoriteProduct,
  fetchFavoritedProductIds,
  fetchMyFavoriteProducts,
  unfavoriteProduct
} from '../../app/features/commerce/api/product-favorite'
import type { Fetcher } from '../../app/services/http'

function recordingFetcher<T>(data: T) {
  const calls: Array<{ url: string; options: unknown }> = []
  const fetcher = vi.fn(async (url: string, options: unknown) => {
    calls.push({ url, options })
    return { code: 200, data }
  }) as unknown as Fetcher
  return { calls, fetcher }
}

describe('product favorite api', () => {
  it('favoriteProduct PUTs to the product path', async () => {
    const { calls, fetcher } = recordingFetcher(true)

    expect(await favoriteProduct('100', { fetcher })).toBe(true)
    expect(calls[0]?.url).toBe('/api/commerce/product-favorites/100')
    expect((calls[0]?.options as { method: string }).method).toBe('PUT')
  })

  it('unfavoriteProduct DELETEs the same path', async () => {
    const { calls, fetcher } = recordingFetcher(false)

    expect(await unfavoriteProduct('100', { fetcher })).toBe(false)
    expect(calls[0]?.url).toBe('/api/commerce/product-favorites/100')
    expect((calls[0]?.options as { method: string }).method).toBe('DELETE')
  })

  it('fetchFavoritedProductIds asks about a whole page at once and stringifies the ids', async () => {
    // 线上刻意给 number，验证映射层会字符串化
    const { calls, fetcher } = recordingFetcher([100, 102])

    const ids = await fetchFavoritedProductIds(['100', '101', '102'], { fetcher })

    expect(calls[0]?.url).toBe('/api/commerce/product-favorites/contains')
    expect((calls[0]?.options as { query: Record<string, unknown> }).query)
      .toEqual({ productIds: '100,101,102' })
    expect(ids).toEqual(['100', '102'])
  })

  it('fetchMyFavoriteProducts normalizes the page through the storefront mapper', async () => {
    // 线上给 number 型 id 与金额；收藏列表和店面返回的是同一份商品视图，
    // 共用一个映射，两边才不会在 id 字符串化上分叉
    const { calls, fetcher } = recordingFetcher({
      content: [{ id: 42, merchantId: 11, categoryId: 3, minPriceAmount: 39.9, skus: [] }],
      totalElements: 1, totalPages: 1, number: 0, size: 20
    })

    const page = await fetchMyFavoriteProducts({ page: 2, size: 20 }, { fetcher })

    expect(calls[0]?.url).toBe('/api/commerce/product-favorites')
    expect((calls[0]?.options as { query: Record<string, unknown> }).query)
      .toEqual({ page: 2, size: 20 })
    expect(page.content[0]?.id).toBe('42')
    expect(page.content[0]?.merchantId).toBe('11')
    expect(page.content[0]?.minPriceAmount).toBe('39.9')
  })

  it('skips the request entirely for an empty batch', async () => {
    const { calls, fetcher } = recordingFetcher([])

    expect(await fetchFavoritedProductIds([], { fetcher })).toEqual([])
    expect(calls).toHaveLength(0)
  })
})
