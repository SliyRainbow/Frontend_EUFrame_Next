import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import { normalizeAmount, type ApiAmount } from '../../../utils/amount'
import type { ShopOffers } from '../model/promotion'
import type { ProductCategoryOption, StorefrontCurrencyType, StorefrontDiscovery, StorefrontProduct, StorefrontSort } from '../model/storefront'
import { mapShippingPolicy, mapSpendDiscount } from './merchantPromotion'

/**
 * 店面接口。
 *
 * <p>这三个端点对游客开放（SecurityConfig 里 `GET /api/v1/commerce/storefront/**` 是 permitAll），
 * 所以调用方不需要先判断登录状态。</p>
 */
export interface StorefrontRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

/** 与后端 `PageResult` 对齐；页码对外 1 起。 */
export interface StorefrontProductPage {
  content: StorefrontProduct[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

/**
 * 商品列表的查询条件。
 *
 * <p>categoryId 传根分类时，后端自动带上其启用中子分类的商品——
 * 前端不需要为"选根看全部子类"自己展开 id 列表。</p>
 */
export interface StorefrontProductQuery {
  merchantId?: string | null
  categoryId?: string | null
  /** 缺省由后端按 latest 处理。 */
  sort?: StorefrontSort
  /** 匹配标题/副标题；null/空串表示不筛选。 */
  keyword?: string | null
  /** 币种筛选：CASH（现金）/ POINTS（积分）；缺省不限。 */
  currencyType?: StorefrontCurrencyType | null
  /** 最低价（非负）；缺省不限。 */
  minPrice?: number | null
  /** 最高价（非负，且 >= minPrice）；缺省不限。 */
  maxPrice?: number | null
  /** 仅看有货；true 时传参，缺省/false 省略。 */
  inStockOnly?: boolean | null
  page: number
  size: number
}

const BASE_PATH = '/api/v1/commerce/storefront'

/** 首页导购由一次有限查询提供，上新与类目预览均经过可售性过滤。 */
export async function fetchStorefrontDiscovery(options: StorefrontRequestOptions = {}): Promise<StorefrontDiscovery> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(() => fetcher<{
    arrivals: StorefrontProductWire[]
    promotions: StorefrontProductWire[]
    departments: Array<{ category: Parameters<typeof mapCategoryOption>[0]; products: StorefrontProductWire[] }>
  }>(`${BASE_PATH}/discovery`,
    buildOptions({ apiBase: options.apiBase, signal: options.signal })), 'api.commerce.fetchStorefrontProducts')
  return {
    arrivals: result.arrivals.map(mapStorefrontProduct),
    promotions: result.promotions.map(mapStorefrontProduct),
    departments: result.departments.map(department => ({ category: mapCategoryOption(department.category), products: department.products.map(mapStorefrontProduct) }))
  }
}

/**
 * 线上 id 可能是 JSON number，进模型前统一字符串化（精度坑不能留到页面里）。
 * 曾经没做这层归一：详情页带出去的 skuId 是字符串、详情接口回来的 sku.id 是数字，
 * 结算页 `===` 比较永远落空，直接表现成"没有可结算的商品"。
 */
export type StorefrontProductWire = Omit<StorefrontProduct, 'id' | 'merchantId' | 'categoryId' | 'videoUrl' | 'skus' | 'minPriceAmount' | 'originalAmount' | 'skuCount' | 'imageUrls' | 'attributes' | 'productDiscount'> & {
  id: ApiId
  merchantId: ApiId
  categoryId: ApiId | null
  videoUrl?: StorefrontProduct['videoUrl'] | null
  /** BigDecimal 线上是 JSON number：进模型前归一成字符串 */
  minPriceAmount: ApiAmount
  originalAmount?: ApiAmount
  skuCount?: number | null
  /**
   * 图册与参数在 V59 才加进 `ProductView`，这里按"可能没有"处理：
   * 前后端不是原子上线的，灰度期间新前端可能打到旧后端，
   * 少两个字段不该让整个商品详情页白屏。
   */
  imageUrls?: StorefrontProduct['imageUrls'] | null
  attributes?: StorefrontProduct['attributes'] | null
  /** 当前生效的原生商品折扣，结束时间为空表示长期活动。 */
  productDiscount: { name: string | null; rate: ApiAmount; endsAt: string | null } | null
  skus: Array<Omit<StorefrontProduct['skus'][number], 'id' | 'priceAmount' | 'originalAmount' | 'regularPriceAmount'> & {
    id: ApiId
    priceAmount: ApiAmount
    originalAmount: ApiAmount
    regularPriceAmount: ApiAmount
  }>
}

/**
 * 将店面商品传输 DTO 归一化为领域对象（与 `productFavorite.ts` 收藏商品列表共享一致映射）。
 */
export function mapStorefrontProduct(wire: StorefrontProductWire): StorefrontProduct {
  return {
    ...wire,
    id: normalizeId(wire.id, 'storefront product id'),
    merchantId: normalizeId(wire.merchantId, 'storefront product merchant id'),
    categoryId: wire.categoryId == null ? null : normalizeId(wire.categoryId, 'storefront product category id'),
    videoUrl: wire.videoUrl ?? null,
    minPriceAmount: normalizeAmount(wire.minPriceAmount),
    originalAmount: normalizeAmount(wire.originalAmount),
    skuCount: wire.skuCount ?? 0,
    imageUrls: wire.imageUrls ?? [],
    attributes: wire.attributes ?? [],
    productDiscount: wire.productDiscount
      ? { name: wire.productDiscount.name, rate: normalizeAmount(wire.productDiscount.rate) ?? '0', endsAt: wire.productDiscount.endsAt }
      : null,
    skus: wire.skus.map((sku) => ({
      ...sku,
      id: normalizeId(sku.id, 'storefront sku id'),
      priceAmount: normalizeAmount(sku.priceAmount),
      originalAmount: normalizeAmount(sku.originalAmount),
      regularPriceAmount: normalizeAmount(sku.regularPriceAmount)
    }))
  }
}

/** 分类选项同样过一遍：筛选 chip 的选中比较也是字符串相等。 */
function mapCategoryOption(wire: Omit<ProductCategoryOption, 'id' | 'parentId'> & { id: ApiId; parentId: ApiId | null }): ProductCategoryOption {
  return {
    ...wire,
    id: normalizeId(wire.id, 'category id'),
    parentId: wire.parentId == null ? null : normalizeId(wire.parentId, 'category parent id')
  }
}

export async function fetchStorefrontProducts(
  params: StorefrontProductQuery,
  options: StorefrontRequestOptions = {}
): Promise<StorefrontProductPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<Omit<StorefrontProductPage, 'content'> & { content: StorefrontProductWire[] }>(`${BASE_PATH}/products`, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      // 空值不带参数（buildOptions 会丢掉 undefined 与空串），让后端走各自的不限分支
      query: {
        merchantId: params.merchantId ?? undefined,
        categoryId: params.categoryId ?? undefined,
        sort: params.sort,
        keyword: params.keyword ?? undefined,
        currencyType: params.currencyType ?? undefined,
        minPrice: params.minPrice ?? undefined,
        maxPrice: params.maxPrice ?? undefined,
        inStockOnly: params.inStockOnly ? true : undefined,
        page: params.page,
        size: params.size
      }
    })),
    'api.commerce.fetchStorefrontProducts'
  )
  return { ...page, content: page.content.map(mapStorefrontProduct) }
}

export async function fetchStorefrontProduct(
  productId: string,
  options: StorefrontRequestOptions = {}
): Promise<StorefrontProduct> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const wire = await unwrap(
    () => fetcher<StorefrontProductWire>(`${BASE_PATH}/products/${encodeURIComponent(productId)}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchStorefrontProduct'
  )
  return mapStorefrontProduct(wire)
}

/**
 * 顶栏搜索在商城语境下的联想词（在售商品的标题）。
 *
 * <p>与内容侧的 `/api/v1/search/suggest` 是两个端点：让搜索模块去认识商品，
 * 等于把"只有在售商品存在"这条可见性规则复制到另一个模块里，两边迟早对不上。</p>
 */
export async function fetchStorefrontSuggestions(
  keyword: string,
  options: StorefrontRequestOptions = {}
): Promise<string[]> {
  const trimmed = keyword.trim()
  if (!trimmed) return []
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const data = await unwrap(
    () => fetcher<string[]>(`${BASE_PATH}/suggest`, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: { keyword: trimmed }
    })),
    'api.commerce.fetchStorefrontSuggestions'
  )
  return Array.isArray(data) ? data : []
}

/**
 * 一家店的运费设置与此刻在进行的满减：商品页的「运费 ¥8，满 ¥99 包邮」「满 100 减 10」。
 * 只是展示，一张单实际收多少由结算报价算。
 */
export async function fetchShopOffers(
  merchantId: string,
  options: StorefrontRequestOptions = {}
): Promise<ShopOffers> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const offers = await unwrap(
    () => fetcher<{ shipping: Parameters<typeof mapShippingPolicy>[0]; spendDiscount: Parameters<typeof mapSpendDiscount>[0] | null }>(
      `${BASE_PATH}/shops/${encodeURIComponent(merchantId)}/offers`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchShopOffers'
  )
  return {
    shipping: mapShippingPolicy(offers.shipping),
    spendDiscount: offers.spendDiscount ? mapSpendDiscount(offers.spendDiscount) : null
  }
}

export async function fetchStorefrontCategories(
  options: StorefrontRequestOptions = {}
): Promise<ProductCategoryOption[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const categories = await unwrap(
    () => fetcher<Array<Parameters<typeof mapCategoryOption>[0]>>(`${BASE_PATH}/categories`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchStorefrontCategories'
  )
  return categories.map(mapCategoryOption)
}
