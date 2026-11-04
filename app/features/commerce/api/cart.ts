import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import { normalizeAmount, type ApiAmount } from '../../../utils/amount'
import type { CartItem } from '../model/cart'

/**
 * 买家的购物车接口。
 *
 * <p>归属只从登录身份取，接口没有任何 userId 入参——
 * 让前端传买家 id 就等于把「这是谁的购物车」交给调用方声明。</p>
 */
export interface CartRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

const BASE_PATH = '/api/commerce/cart'

/**
 * 线上形状：id 字段可能是 JSON number（Jackson 对 Long 的默认序列化），
 * 进模型前统一 normalizeId 成字符串，免得精度坑在页面里才炸。
 */
type CartItemApiView = Omit<CartItem, 'itemId' | 'skuId' | 'productId' | 'merchantId' | 'priceAmount'> & {
  itemId: ApiId
  skuId: ApiId
  productId: ApiId | null
  merchantId: ApiId | null
  /** BigDecimal 线上是 JSON number：进模型前归一成字符串，金额计算只认字符串 */
  priceAmount: ApiAmount
}

function mapCartItem(view: CartItemApiView): CartItem {
  return {
    ...view,
    itemId: normalizeId(view.itemId, 'cart item id'),
    skuId: normalizeId(view.skuId, 'cart sku id'),
    productId: view.productId == null ? null : normalizeId(view.productId, 'cart product id'),
    merchantId: view.merchantId == null ? null : normalizeId(view.merchantId, 'cart merchant id'),
    priceAmount: normalizeAmount(view.priceAmount)
  }
}

export async function fetchCart(options: CartRequestOptions = {}): Promise<CartItem[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const items = await unwrap(
    () => fetcher<CartItemApiView[]>(BASE_PATH, buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchCart'
  )
  return items.map(mapCartItem)
}

/** 加购。同一规格已在购物车时后端自动合并数量，返回合并后的条目。 */
export async function addCartItem(
  input: { skuId: string; quantity: number },
  options: CartRequestOptions = {}
): Promise<CartItem> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const item = await unwrap(
    () => fetcher<CartItemApiView>(`${BASE_PATH}/items`,
      // skuId 以十进制字符串上送：Jackson 接受 Long 的字符串形态，精度无损
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: input, signal: options.signal })),
    'api.commerce.addCartItem'
  )
  return mapCartItem(item)
}

export async function changeCartItemQuantity(
  itemId: string,
  quantity: number,
  options: CartRequestOptions = {}
): Promise<CartItem> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const item = await unwrap(
    () => fetcher<CartItemApiView>(`${BASE_PATH}/items/${encodeURIComponent(itemId)}`,
      buildOptions({ apiBase: options.apiBase, method: 'PUT', body: { quantity }, signal: options.signal })),
    'api.commerce.changeCartItemQuantity'
  )
  return mapCartItem(item)
}

/** 批量删除。DELETE 也带 body（要删的条目集合），与后端 RemoveItemsRequest 对齐。 */
export async function removeCartItems(
  itemIds: string[],
  options: CartRequestOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<void>(`${BASE_PATH}/items`,
      buildOptions({ apiBase: options.apiBase, method: 'DELETE', body: { itemIds }, signal: options.signal })),
    'api.commerce.removeCartItems'
  )
}
