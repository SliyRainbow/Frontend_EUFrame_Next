/**
 * 商户/后台商品接口的映射层。
 *
 * 这两个文件曾经完全没有映射层：id 与金额的类型标注是字符串，线上却可能是
 * JSON number——类型谎言。storefront.ts 踩过这个坑（跨页 skuId 比较落空）之后，
 * 归一规则集中到 product-wire.ts，这里钉住两个接入方都过了这层映射。
 */
import { fetchMyProducts, saveProductSku, updateProduct } from '../../app/features/commerce/api/merchant-product'
import { approveProduct, fetchAdminProducts } from '../../app/features/commerce/api/product-review'
import type { Fetcher } from '../../app/services/http'

/** 线上形状：id 与 BigDecimal 金额刻意写成 number。 */
function wireSku() {
  return {
    regularPriceAmount: 39.9, regularPricePoints: null, id: 10,
    skuCode: 'AC-001',
    displayName: '标准款',
    imageUrl: 'https://cdn.example.com/sku.png',
    priceAmount: 39.9,
    pricePoints: null,
    originalAmount: null,
    stockQuantity: 100,
    position: 0,
    active: true,
    acceptsMoney: true,
    acceptsPoints: false
  }
}

function wireProduct(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    merchantId: 11,
    categoryId: 12,
    title: '亚克力立牌',
    subtitle: null,
    description: null,
    coverUrl: null,
    status: 'DRAFT',
    reviewNote: null,
    reviewedAt: null,
    listedAt: null,
    skus: [wireSku()],
    ...overrides
  }
}

function fetcherReturning(payload: unknown) {
  const calls: Array<{ url: string; options: unknown }> = []
  const fetcher = (async (url: string, options: unknown) => {
    calls.push({ url, options })
    return { code: 200, data: payload }
  }) as unknown as Fetcher
  return { calls, fetcher }
}

describe('merchant-product api mapping', () => {
  it('normalizes product/sku ids and amounts on the list page', async () => {
    const { fetcher } = fetcherReturning({
      content: [wireProduct()],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 20
    })

    const page = await fetchMyProducts({ page: 1, size: 20 }, { fetcher })

    const product = page.content[0]!
    expect(product.id).toBe('1')
    expect(product.merchantId).toBe('11')
    expect(product.categoryId).toBe('12')
    expect(product.skus[0]!.id).toBe('10')
    expect(product.skus[0]!.priceAmount).toBe('39.9')
    expect(product.skus[0]!.imageUrl).toBe('https://cdn.example.com/sku.png')
  })

  it('saveProductSku sends imageUrl in the body and maps the response', async () => {
    const { calls, fetcher } = fetcherReturning(wireProduct())

    const product = await saveProductSku('1', {
      skuId: null,
      displayName: '标准款',
      imageUrl: 'https://cdn.example.com/new.png',
      priceAmount: '39.90',
      position: 0
    }, { fetcher })

    const options = calls[0]?.options as { body: Record<string, unknown> }
    expect(calls[0]?.url).toBe('/api/commerce/merchant/products/1/skus')
    expect(options.body).toMatchObject({ displayName: '标准款', imageUrl: 'https://cdn.example.com/new.png' })
    expect(product.skus[0]!.id).toBe('10')
  })

  it('updateProduct PUTs the whole listing including the category, and reads the gallery back', async () => {
    // 后端 PUT 是整体替换：分类、图册、参数都要随每次编辑提交，响应里也要把它们带回来
    const { calls, fetcher } = fetcherReturning(wireProduct({
      imageUrls: ['https://cdn.example.com/a.png'],
      attributes: [{ name: '材质', value: '亚克力' }]
    }))

    const product = await updateProduct('1', {
      title: '亚克力立牌',
      categoryId: '12',
      imageUrls: ['https://cdn.example.com/a.png'],
      attributes: [{ name: '材质', value: '亚克力' }]
    }, { fetcher })

    expect(calls[0]).toMatchObject({
      url: '/api/commerce/merchant/products/1',
      options: { method: 'PUT', body: { categoryId: '12', imageUrls: ['https://cdn.example.com/a.png'] } }
    })
    expect(product.categoryId).toBe('12')
    expect(product.imageUrls).toEqual(['https://cdn.example.com/a.png'])
    expect(product.attributes).toEqual([{ name: '材质', value: '亚克力' }])
  })
})

describe('product-review api mapping', () => {
  it('normalizes the admin page including reviewerUserId', async () => {
    const { fetcher } = fetcherReturning({
      content: [{ ...wireProduct(), reviewerUserId: 900 }],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 20
    })

    const page = await fetchAdminProducts({ status: 'IN_REVIEW', page: 1, size: 20 }, { fetcher })

    expect(page.content[0]!.id).toBe('1')
    expect(page.content[0]!.reviewerUserId).toBe('900')
    expect(page.content[0]!.skus[0]!.id).toBe('10')
  })

  it('maps the action response the same way', async () => {
    const { calls, fetcher } = fetcherReturning({ ...wireProduct(), status: 'LISTED', reviewerUserId: null })

    const product = await approveProduct('1', '', { fetcher })

    expect(calls[0]?.url).toBe('/api/admin/commerce/products/1/approve')
    expect(product.id).toBe('1')
    expect(product.reviewerUserId).toBeNull()
  })
})
