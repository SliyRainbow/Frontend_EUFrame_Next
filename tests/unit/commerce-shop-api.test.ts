import { fetchShopContact, fetchStorefrontShop } from '../../app/features/commerce/api/shop'
import { fetchStorefrontProducts } from '../../app/features/commerce/api/storefront'
import type { Fetcher } from '../../app/services/http'

it('normalizes public shop and support identifiers and carries only product context in the request', async () => {
  const shop = { id: 11, displayName: '店铺', summary: '店铺介绍', avatarUrl: null }
  const fetcher = vi.fn(async (url: string) => ({ data: url.endsWith('/contact')
    ? { shop, userId: '9007199254740993', displayName: '店主', avatarUrl: null, product: { id: 101, title: '商品', coverUrl: null } }
    : shop })) as unknown as Fetcher
  expect((await fetchStorefrontShop('11', { fetcher })).id).toBe('11')
  const contact = await fetchShopContact('11', '101', { fetcher })
  expect(contact.userId).toBe('9007199254740993')
  expect(contact.shop.id).toBe('11')
  expect(contact.product?.id).toBe('101')
  expect(contact.order).toBeNull()
  expect(fetcher).toHaveBeenLastCalledWith('/api/v1/commerce/shops/11/contact', expect.objectContaining({ query: { productId: '101' } }))
})

it('sends orderId and normalizes verified order context in shop contact responses', async () => {
  const shop = { id: 11, displayName: '店铺', summary: null, avatarUrl: null }
  const fetcher = vi.fn(async () => ({
    data: {
      shop,
      userId: '9007199254740993',
      displayName: '店主',
      avatarUrl: null,
      product: null,
      order: { id: 9007199254740995n.toString(), orderNo: 'EU20261001001', status: 'SHIPPED', coverUrl: 'https://cdn.example/cover.png', summaryTitle: '限定徽章' }
    }
  })) as unknown as Fetcher

  const contact = await fetchShopContact('11', null, { orderId: '9007199254740995', fetcher })
  expect(contact.product).toBeNull()
  expect(contact.order).toEqual({
    id: '9007199254740995',
    orderNo: 'EU20261001001',
    status: 'SHIPPED',
    coverUrl: 'https://cdn.example/cover.png',
    summaryTitle: '限定徽章'
  })
  expect(fetcher).toHaveBeenCalledWith('/api/v1/commerce/shops/11/contact', expect.objectContaining({ query: { orderId: '9007199254740995' } }))
})

it('preserves the merchant scope for product queries with search, sorting and pagination', async () => {
  const fetcher = vi.fn(async () => ({ data: { content: [], totalElements: 0, totalPages: 0, number: 1, size: 20 } })) as unknown as Fetcher
  await fetchStorefrontProducts({ merchantId: '11', categoryId: '2', keyword: '立牌', sort: 'price_desc', page: 2, size: 20 }, { fetcher })
  expect(fetcher).toHaveBeenCalledWith('/api/v1/commerce/storefront/products', expect.objectContaining({ query: {
    merchantId: '11', categoryId: '2', keyword: '立牌', sort: 'price_desc', page: 2, size: 20
  } }))
})
