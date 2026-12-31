/**
 * 店面接口的 ID 归一化。
 *
 * 回归守护：线上 id 可能是 JSON number。曾经没归一时，详情页带出去的 skuId 是字符串、
 * 详情接口回来的 sku.id 是数字，结算页 `===` 比较永远落空——用户点"立即购买"
 * 看到的是"没有可结算的商品"。这层归一是那类跨页 id 比较的根基。
 */
import { fetchStorefrontProduct, fetchStorefrontProducts, fetchStorefrontCategories } from '../../app/features/commerce/api/storefront'
import type { Fetcher } from '../../app/services/http'

function wireSku(id: number | string) {
  return {
    regularPriceAmount: '30.00', regularPricePoints: null, id,
    skuCode: null,
    displayName: '默认',
    imageUrl: 'https://cdn.example.com/sku.png',
    priceAmount: '30.00',
    pricePoints: null,
    originalAmount: null,
    stockQuantity: 7,
    position: 0,
    active: true,
    acceptsMoney: true,
    acceptsPoints: false
  }
}

function wireProduct(id: number | string) {
  return {
    id,
    categoryId: 12,
    title: '笔记本',
    subtitle: null,
    description: null,
    coverUrl: null,
    listedAt: null,
    merchantId: 1,
    merchantName: '官方小店',
    minPriceAmount: '30.00',
    minPricePoints: null,
    soldOut: false,
    skus: [wireSku(100)]
  }
}

function fetcherReturning(payload: unknown): Fetcher {
  return (() => Promise.resolve({ data: payload })) as unknown as Fetcher
}

describe('storefront api id normalization', () => {
  it('normalizes numeric product and sku ids to strings on detail', async () => {
    const product = await fetchStorefrontProduct('42', { fetcher: fetcherReturning(wireProduct(42)) })

    expect(product.id).toBe('42')
    expect(product.merchantId).toBe('1')
    expect(product.categoryId).toBe('12')
    expect(product.skus[0]!.id).toBe('100')
    // 归一后是字符串：跨页 === 比较（结算页按 query 里的 skuId 找规格）依赖这一点
    expect(typeof product.skus[0]!.id).toBe('string')
  })

  it('normalizes numeric amounts to decimal strings', async () => {
    // 后端 BigDecimal 线上是 JSON number：价格面板与规格 chip 的字符串拼接靠这里兜底
    const wire = wireProduct(42)
    wire.skus[0]!.priceAmount = 480 as unknown as string
    const product = await fetchStorefrontProduct('42', { fetcher: fetcherReturning(wire) })

    expect(product.skus[0]!.priceAmount).toBe('480')
    expect(typeof product.skus[0]!.priceAmount).toBe('string')
  })

  it('normalizes ids inside list pages', async () => {
    const page = await fetchStorefrontProducts(
      { page: 1, size: 20 },
      { fetcher: fetcherReturning({ content: [wireProduct(7)], totalElements: 1, totalPages: 1, number: 0, size: 20 }) }
    )

    expect(page.content[0]!.id).toBe('7')
    expect(page.content[0]!.skus[0]!.id).toBe('100')
  })

  it('normalizes category ids and keeps null parentId', async () => {
    const categories = await fetchStorefrontCategories({
      fetcher: fetcherReturning([
        { id: 10, parentId: null, slug: 'accessories', displayName: '饰品/挂件', description: null },
        { id: 11, parentId: 10, slug: 'badges', displayName: '徽章/吧唧', description: null }
      ])
    })

    expect(categories[0]!.id).toBe('10')
    expect(categories[0]!.parentId).toBeNull()
    expect(categories[1]!.parentId).toBe('10')
  })

  it('passes sku imageUrl through untouched', async () => {
    // imageUrl 是 string|null，没有 number 精度问题，映射层原样透传即可
    const product = await fetchStorefrontProduct('42', { fetcher: fetcherReturning(wireProduct(42)) })

    expect(product.skus[0]!.imageUrl).toBe('https://cdn.example.com/sku.png')

    const wire = wireProduct(42)
    wire.skus[0]!.imageUrl = null as unknown as string
    const noImage = await fetchStorefrontProduct('42', { fetcher: fetcherReturning(wire) })
    expect(noImage.skus[0]!.imageUrl).toBeNull()
  })

  it('forwards currencyType, minPrice, maxPrice, and inStockOnly when provided', async () => {
    const fetcher = vi.fn(async () => ({
      data: { content: [], totalElements: 0, totalPages: 0, number: 0, size: 20 }
    }))

    await fetchStorefrontProducts(
      {
        merchantId: '11',
        categoryId: '2',
        keyword: '徽章',
        sort: 'price_asc',
        currencyType: 'POINTS',
        minPrice: 0,
        maxPrice: 500,
        inStockOnly: true,
        page: 1,
        size: 20
      },
      { fetcher: fetcher as unknown as Fetcher }
    )

    expect(fetcher).toHaveBeenCalledWith(
      '/api/v1/commerce/storefront/products',
      expect.objectContaining({
        query: {
          merchantId: '11',
          categoryId: '2',
          keyword: '徽章',
          sort: 'price_asc',
          currencyType: 'POINTS',
          minPrice: 0,
          maxPrice: 500,
          inStockOnly: true,
          page: 1,
          size: 20
        }
      })
    )
  })

  it('omits optional currency, price, and false inStockOnly params', async () => {
    const fetcher = vi.fn(async () => ({
      data: { content: [], totalElements: 0, totalPages: 0, number: 0, size: 20 }
    }))

    await fetchStorefrontProducts(
      {
        currencyType: null,
        minPrice: null,
        maxPrice: null,
        inStockOnly: false,
        page: 1,
        size: 20
      },
      { fetcher: fetcher as unknown as Fetcher }
    )

    expect(fetcher).toHaveBeenCalledWith(
      '/api/v1/commerce/storefront/products',
      expect.objectContaining({
        query: {
          page: 1,
          size: 20
        }
      })
    )
  })

  it.each(['sales_desc', 'rating_desc'] as const)('forwards %s sort query param verbatim', async (sort) => {
    const fetcher = vi.fn(async () => ({
      data: { content: [], totalElements: 0, totalPages: 0, number: 0, size: 20 }
    }))

    await fetchStorefrontProducts(
      { sort, page: 1, size: 20 },
      { fetcher: fetcher as unknown as Fetcher }
    )

    expect(fetcher).toHaveBeenCalledWith(
      '/api/v1/commerce/storefront/products',
      expect.objectContaining({
        query: {
          sort,
          page: 1,
          size: 20
        }
      })
    )
  })
})
