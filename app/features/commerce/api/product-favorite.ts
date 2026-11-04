import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import {
  mapStorefrontProduct,
  type StorefrontProductPage,
  type StorefrontProductWire
} from './storefront'

/**
 * 商品收藏（心愿单）接口。
 *
 * <p>用 PUT/DELETE 而不是 POST /toggle：收藏是一个「有或没有」的状态，
 * PUT 与 DELETE 天然幂等——连点两下心形不会在服务端来回翻转，
 * 重试也不会把状态弄反。</p>
 *
 * <p>全段路径要求登录；未登录时前端直接渲染空心，不发请求。</p>
 */
export interface ProductFavoriteRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

const BASE_PATH = '/api/commerce/product-favorites'

/** 收藏一件商品。返回收藏后的状态（恒为 true），调用方据此渲染心形。 */
export async function favoriteProduct(
  productId: string,
  options: ProductFavoriteRequestOptions = {}
): Promise<boolean> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<boolean>(`${BASE_PATH}/${encodeURIComponent(productId)}`,
      buildOptions({ apiBase: options.apiBase, method: 'PUT', signal: options.signal })),
    'api.commerce.favoriteProduct'
  )
}

/** 取消收藏。返回取消后的状态（恒为 false）。 */
export async function unfavoriteProduct(
  productId: string,
  options: ProductFavoriteRequestOptions = {}
): Promise<boolean> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<boolean>(`${BASE_PATH}/${encodeURIComponent(productId)}`,
      buildOptions({ apiBase: options.apiBase, method: 'DELETE', signal: options.signal })),
    'api.commerce.unfavoriteProduct'
  )
}

/**
 * 我收藏的商品，新收藏的在前。页码对外 1 起。
 *
 * <p>已下架商品不出现——后端的列表与计数用的是同一个可见性条件，
 * 所以不会有「收藏显示 5 件、点进去只有 3 件」。</p>
 */
export async function fetchMyFavoriteProducts(
  request: { page?: number, size?: number } = {},
  options: ProductFavoriteRequestOptions = {}
): Promise<StorefrontProductPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<Omit<StorefrontProductPage, 'content'> & { content: StorefrontProductWire[] }>(
      BASE_PATH,
      buildOptions({
        apiBase: options.apiBase,
        signal: options.signal,
        query: { page: request.page, size: request.size }
      })
    ),
    'api.commerce.fetchMyFavoriteProducts'
  )
  return { ...page, content: page.content.map(mapStorefrontProduct) }
}

/**
 * 这一批商品里我收藏了哪些。
 *
 * <p>一次问一页，而不是逐件问——店面一页二十件商品，逐件查就是二十次往返。</p>
 */
export async function fetchFavoritedProductIds(
  productIds: string[],
  options: ProductFavoriteRequestOptions = {}
): Promise<string[]> {
  if (productIds.length === 0) return []
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const ids = await unwrap(
    () => fetcher<ApiId[]>(`${BASE_PATH}/contains`, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: { productIds: productIds.join(',') }
    })),
    'api.commerce.fetchFavoritedProductIds'
  )
  // 线上可能是 JSON number：进模型前统一字符串化，才能和页面持有的 id 直接比较
  return ids.map((id) => normalizeId(id, 'favorited product id'))
}
