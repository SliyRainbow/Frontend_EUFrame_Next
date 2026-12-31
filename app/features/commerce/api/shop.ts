import { buildOptions, getDefaultFetcher, unwrap, type ApiRequestOptions } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import type { ShopContact, ShopContactOrder, StorefrontShop } from '../model/shop'

type ShopWire = Omit<StorefrontShop, 'id'> & { id: ApiId }
type ContactOrderWire = Omit<ShopContactOrder, 'id'> & { id: ApiId }
type ContactWire = Omit<ShopContact, 'userId' | 'shop' | 'product' | 'order'> & {
  userId: ApiId
  shop: ShopWire
  product: (Omit<NonNullable<ShopContact['product']>, 'id'> & { id: ApiId }) | null
  order?: ContactOrderWire | null
}

export interface ShopContactRequestOptions extends ApiRequestOptions {
  orderId?: string | null
}

function mapShop(shop: ShopWire): StorefrontShop {
  return { ...shop, id: normalizeId(shop.id, 'shop id') }
}

export async function fetchStorefrontShop(merchantId: string, options: ApiRequestOptions = {}): Promise<StorefrontShop> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const shop = await unwrap(() => fetcher<ShopWire>(`/api/v1/commerce/storefront/shops/${encodeURIComponent(merchantId)}`,
    buildOptions({ apiBase: options.apiBase, signal: options.signal })), 'api.commerce.fetchStorefrontShop')
  return mapShop(shop)
}

export async function fetchShopContact(merchantId: string, productId: string | null = null, options: ShopContactRequestOptions = {}): Promise<ShopContact> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const query: Record<string, string | undefined> = {}
  if (productId) query.productId = productId
  if (options.orderId) query.orderId = options.orderId
  const contact = await unwrap(() => fetcher<ContactWire>(`/api/v1/commerce/shops/${encodeURIComponent(merchantId)}/contact`,
    buildOptions({ apiBase: options.apiBase, signal: options.signal, query })), 'api.commerce.fetchShopContact')
  return {
    ...contact,
    userId: normalizeId(contact.userId, 'shop contact id'),
    shop: mapShop(contact.shop),
    product: contact.product ? { ...contact.product, id: normalizeId(contact.product.id, 'product id') } : null,
    order: contact.order ? { ...contact.order, id: normalizeId(contact.order.id, 'order id') } : null
  }
}
