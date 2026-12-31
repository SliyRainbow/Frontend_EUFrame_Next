import type { ProductAttribute, ProductSku } from './product'
import type { ActiveProductDiscount } from './promotion'

export type { ProductAttribute, ProductSku } from './product'

/**
 * 买家视角的商品。
 *
 * <p>与商户/后台视角的 `Product` 刻意是两个类型，而不是给它加可选字段：
 * 店面接口本来就不下发审核痕迹（谁处置的、为什么、什么时候），
 * 用同一个类型意味着这些字段在买家侧永远是"类型上存在但运行时没有"，
 * 早晚有人对着类型去读它们。</p>
 */
export interface StorefrontProduct {
  id: string
  categoryId: string | null
  title: string
  subtitle: string | null
  description: string | null
  coverUrl: string | null
  /** 商品详情首屏主图介绍视频地址；未配置或列表卡片响应中为 null。 */
  videoUrl: string | null
  /**
   * 商品图册，顺序即商户排的展示顺序，首图通常与 `coverUrl` 同一张。
   *
   * <p>列表接口为省传输量不下发（与 `skus` 同理），只有详情接口是完整的；
   * 两边都是 `ProductView` 的同一份结构，所以类型上不做可选，列表里是空数组。</p>
   */
  imageUrls: string[]
  /** 商品参数表；同样只有详情接口下发，列表里是空数组。 */
  attributes: ProductAttribute[]
  listedAt: string | null
  merchantId: string
  /** 卖家展示名；商户查不到时为 null，由展示层兜底。 */
  merchantName: string | null
  /** 店铺头像：店铺自己设的，没设时是店主的个人头像；两者都没有时为 null，展示层画首字头像。 */
  merchantAvatarUrl: string | null
  /** 起售价（现金）；没有任何规格支持现金时为 null。 */
  minPriceAmount: string | null
  /** 起售价（积分）；没有任何规格支持积分时为 null。 */
  minPricePoints: number | null
  /**
   * 划线价：起售那条规格的原价。
   *
   * <p>后端保证它与 `minPriceAmount` 出自同一条规格，且严格高于现价——
   * 否则为 null。展示层因此可以无脑画，不用自己判"这个折扣是不是假的"。</p>
   */
  originalAmount: string | null
  /** 最低积分价对应规格的活动前价；没有商品折扣时为空。 */
  originalPoints: number | null
  /** 在售规格数，卡片用来提示"多规格可选"。列表与详情都下发。 */
  skuCount: number
  soldOut: boolean
  /** 列表接口不下发规格明细（一页二十件×若干规格是几倍传输量），详情接口才有。 */
  skus: ProductSku[]
  /**
   * 此刻生效的商品折扣；没有为 null。规格价与起售价已经是折后价、划线价是折前价——
   * 价格照常画，它只用来画「限时几折」与倒计时。
   */
  productDiscount: ActiveProductDiscount | null
}

export interface ProductCategoryOption {
  id: string
  parentId: string | null
  slug: string
  displayName: string
  description: string | null
}

/** 首页导购只引用目录中的真实在售商品，不改变目录总数与排序。 */
export interface StorefrontDiscovery {
  arrivals: StorefrontProduct[]
  promotions: StorefrontProduct[]
  departments: Array<{ category: ProductCategoryOption; products: StorefrontProduct[] }>
}

/**
 * 列表排序。取值与后端的排序枚举一一对应，两处必须同步改：
 * latest 最新上架（默认）；sales_desc 销量最高；rating_desc 评分最高；
 * price_* 在 currencyType=POINTS 时按积分起价排，否则按现金起价排。
 */
export type StorefrontSort = 'latest' | 'sales_desc' | 'rating_desc' | 'price_asc' | 'price_desc'

export const STOREFRONT_SORTS: readonly StorefrontSort[] = [
  'latest',
  'sales_desc',
  'rating_desc',
  'price_asc',
  'price_desc'
]

/**
 * 店面币种筛选。严格区隔现金（余额）与积分，不提供任何汇率换算。
 */
export type StorefrontCurrencyType = 'CASH' | 'POINTS'

export const STOREFRONT_CURRENCY_TYPES: readonly StorefrontCurrencyType[] = ['CASH', 'POINTS']

export interface StorefrontFilterState {
  currencyType: StorefrontCurrencyType | null
  minPrice: number | null
  maxPrice: number | null
  inStockOnly: boolean
}

export type StorefrontPriceRangeError = 'invalid' | 'negative' | 'inverted'

export type StorefrontPriceRangeValidation =
  | { valid: true; minPrice: number | null; maxPrice: number | null }
  | { valid: false; error: StorefrontPriceRangeError }

function firstQueryString(raw: unknown): string | undefined {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed ? trimmed : undefined
}

export function parseStorefrontCurrency(raw: unknown): StorefrontCurrencyType | null {
  const value = firstQueryString(raw)
  return value && (STOREFRONT_CURRENCY_TYPES as readonly string[]).includes(value)
    ? (value as StorefrontCurrencyType)
    : null
}

export function parseStorefrontPrice(raw: unknown): number | null {
  const value = firstQueryString(raw)
  if (!value || value.startsWith('-')) return null
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed < 0) return null
  return parsed
}

export function parseStorefrontInStock(raw: unknown): boolean {
  return firstQueryString(raw) === 'true'
}

/**
 * 从路由查询串解析店面筛选条件；无效、负数或倒挂的价格区间会被安全忽略，避免透传非法参数触发后端 400。
 */
export function parseStorefrontFilters(query: Record<string, unknown>): StorefrontFilterState {
  const currencyType = parseStorefrontCurrency(query.currencyType)
  const rawMin = parseStorefrontPrice(query.minPrice)
  const rawMax = parseStorefrontPrice(query.maxPrice)
  const inverted = rawMin !== null && rawMax !== null && rawMin > rawMax
  return {
    currencyType,
    minPrice: inverted ? null : rawMin,
    maxPrice: inverted ? null : rawMax,
    inStockOnly: parseStorefrontInStock(query.inStockOnly)
  }
}

function parsePriceDraft(raw: string): { ok: true; value: number | null } | { ok: false; error: 'invalid' | 'negative' } {
  const trimmed = raw.trim()
  if (!trimmed) return { ok: true, value: null }
  const parsed = Number(trimmed)
  if (!Number.isFinite(parsed)) return { ok: false, error: 'invalid' }
  if (parsed < 0 || trimmed.startsWith('-')) return { ok: false, error: 'negative' }
  return { ok: true, value: parsed }
}

/**
 * 提交前校验用户输入的价格区间，阻止负数、非数字或最低价高于最高价的请求发往后端。
 */
export function validateStorefrontPriceRange(minRaw: string, maxRaw: string): StorefrontPriceRangeValidation {
  const minResult = parsePriceDraft(minRaw)
  if ('error' in minResult) return { valid: false, error: minResult.error }
  const maxResult = parsePriceDraft(maxRaw)
  if ('error' in maxResult) return { valid: false, error: maxResult.error }
  if (minResult.value !== null && maxResult.value !== null && minResult.value > maxResult.value) {
    return { valid: false, error: 'inverted' }
  }
  return { valid: true, minPrice: minResult.value, maxPrice: maxResult.value }
}

/** 顶层分类：店面把它们摆成一排筛选。 */
export function rootCategories(all: ProductCategoryOption[]): ProductCategoryOption[] {
  return all.filter((category) => category.parentId === null)
}

/**
 * 某根分类下的子分类：选中根分类后，店面把它们摆成第二排筛选。
 * 顺序直接沿用接口下发的（position asc, id asc），展示层不再重排。
 */
export function childCategories(all: ProductCategoryOption[], rootId: string): ProductCategoryOption[] {
  return all.filter((category) => category.parentId === rootId)
}

/**
 * 是否有价可展示。
 *
 * <p>后端保证每条 SKU 至少有一个价格，但一件商品可能所有规格都已停用，
 * 那时两个起售价都会是 null——卡片要显示"暂无报价"而不是一个空白。</p>
 */
export function hasPrice(product: StorefrontProduct): boolean {
  return product.minPriceAmount !== null || product.minPricePoints !== null
}

/**
 * 同一规格一次最多买几件，购物车里同一规格也是这个上限。
 * 与后端 `OrderLine.MAX_QUANTITY` 一致：超过的结算与加购都会被拒。
 */
export const MAX_PURCHASE_QUANTITY = 999

/** 不限量的规格也给一次购买的数量一个软上限。 */
export const UNLIMITED_PURCHASE_CAP = 99

/** 规格还能不能买：不限量（库存为 null）或还有库存。 */
export function skuInStock(sku: Pick<ProductSku, 'stockQuantity'>): boolean {
  return sku.stockQuantity === null || sku.stockQuantity > 0
}

/**
 * 一次最多买几件：跟随库存但不超过 {@link MAX_PURCHASE_QUANTITY}，不限量时取软上限。
 *
 * <p>至少为 1——售罄由 {@link skuInStock} 另行拦下，数量步进器不必为此进入"上限 0"的怪状态。</p>
 */
export function purchaseLimit(sku: Pick<ProductSku, 'stockQuantity'> | null): number {
  const stock = sku?.stockQuantity ?? null
  return stock === null ? UNLIMITED_PURCHASE_CAP : Math.min(Math.max(stock, 1), MAX_PURCHASE_QUANTITY)
}
