import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeAmount, type ApiAmount } from '../../../utils/amount'
import { normalizeId, type ApiId } from '../../../utils/id'
import type { ProductDiscount, ShippingPolicy, SpendDiscount } from '../model/promotion'

/**
 * 店主设置自己店的运费与满减、给自己的商品设商品折扣。
 *
 * <p>与其余店主接口一样不接受 merchantId——哪家店由登录者的商户身份决定；别家的商品是 404。
 * 运费与促销都是卖价的一部分：被暂停、关闭的店能看不能改（后端拒绝），页面据工作台状态置为只读。</p>
 */
export interface MerchantPromotionRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

const BASE_PATH = '/api/commerce/merchant'

interface ShippingPolicyApiView {
  feeAmount: ApiAmount
  feePoints: number
  freeOverAmount: ApiAmount
  freeOverPoints: number | null
}

interface SpendDiscountApiView {
  tiers: { threshold: ApiAmount; discount: ApiAmount }[]
  startsAt: string | null
  endsAt: string | null
}

interface ProductDiscountApiView {
  productId: ApiId
  name: string | null
  rate: ApiAmount
  startsAt: string
  endsAt: string | null
}

export function mapShippingPolicy(view: ShippingPolicyApiView): ShippingPolicy {
  return {
    feeAmount: normalizeAmount(view.feeAmount) ?? '0',
    feePoints: view.feePoints ?? 0,
    freeOverAmount: normalizeAmount(view.freeOverAmount),
    freeOverPoints: view.freeOverPoints ?? null
  }
}

export function mapSpendDiscount(view: SpendDiscountApiView): SpendDiscount {
  return {
    tiers: view.tiers.map((tier) => ({
      threshold: normalizeAmount(tier.threshold) ?? '0',
      discount: normalizeAmount(tier.discount) ?? '0'
    })),
    startsAt: view.startsAt ?? null,
    endsAt: view.endsAt ?? null
  }
}

function mapProductDiscount(view: ProductDiscountApiView): ProductDiscount {
  return {
    productId: normalizeId(view.productId, 'product discount product id'),
    name: view.name,
    rate: normalizeAmount(view.rate) ?? '0',
    startsAt: view.startsAt,
    endsAt: view.endsAt
  }
}

function productDiscountPath(productId: string): string {
  return `${BASE_PATH}/products/${encodeURIComponent(productId)}/discount`
}

/** 本店的运费设置；没设过时后端给全 0（包邮）。 */
export async function fetchShippingPolicy(options: MerchantPromotionRequestOptions = {}): Promise<ShippingPolicy> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const policy = await unwrap(
    () => fetcher<ShippingPolicyApiView>(`${BASE_PATH}/shipping-policy`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchShippingPolicy'
  )
  return mapShippingPolicy(policy)
}

/** 整份替换运费设置。已经下了的单不受影响：运费在开单那一刻就算进了订单。 */
export async function saveShippingPolicy(
  policy: ShippingPolicy,
  options: MerchantPromotionRequestOptions = {}
): Promise<ShippingPolicy> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const saved = await unwrap(
    () => fetcher<ShippingPolicyApiView>(`${BASE_PATH}/shipping-policy`,
      buildOptions({ apiBase: options.apiBase, method: 'PUT', body: policy, signal: options.signal })),
    'api.commerce.saveShippingPolicy'
  )
  return mapShippingPolicy(saved)
}

/** 本店的满减（含还没开始、已经结束的）；没设为 null。 */
export async function fetchSpendDiscount(
  options: MerchantPromotionRequestOptions = {}
): Promise<SpendDiscount | null> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const discount = await unwrap(
    () => fetcher<SpendDiscountApiView | null>(`${BASE_PATH}/spend-discount`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchSpendDiscount'
  )
  return discount ? mapSpendDiscount(discount) : null
}

/** 整份替换满减（档位一起换）。 */
export async function saveSpendDiscount(
  discount: SpendDiscount,
  options: MerchantPromotionRequestOptions = {}
): Promise<SpendDiscount> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const saved = await unwrap(
    () => fetcher<SpendDiscountApiView>(`${BASE_PATH}/spend-discount`,
      buildOptions({ apiBase: options.apiBase, method: 'PUT', body: discount, signal: options.signal })),
    'api.commerce.saveSpendDiscount'
  )
  return mapSpendDiscount(saved)
}

/** 撤掉满减（提前结束）。 */
export async function cancelSpendDiscount(options: MerchantPromotionRequestOptions = {}): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<null>(`${BASE_PATH}/spend-discount`,
      buildOptions({ apiBase: options.apiBase, method: 'DELETE', signal: options.signal })),
    'api.commerce.cancelSpendDiscount'
  )
}

/** 这件商品的商品折扣（含还没开始、已经过期的）；没设为 null。 */
export async function fetchProductDiscount(
  productId: string,
  options: MerchantPromotionRequestOptions = {}
): Promise<ProductDiscount | null> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const sale = await unwrap(
    () => fetcher<ProductDiscountApiView | null>(productDiscountPath(productId),
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchProductDiscount'
  )
  return sale ? mapProductDiscount(sale) : null
}

/** 设或整份替换商品折扣：rate 是折扣率（0.85 即 8.5 折）。 */
export async function saveProductDiscount(
  productId: string,
  input: { name: string | null; rate: string; startsAt: string; endsAt: string | null },
  options: MerchantPromotionRequestOptions = {}
): Promise<ProductDiscount> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const saved = await unwrap(
    () => fetcher<ProductDiscountApiView>(productDiscountPath(productId),
      buildOptions({ apiBase: options.apiBase, method: 'PUT', body: input, signal: options.signal })),
    'api.commerce.saveProductDiscount'
  )
  return mapProductDiscount(saved)
}

/** 提前结束（或撤掉还没开始的）商品折扣。 */
export async function cancelProductDiscount(
  productId: string,
  options: MerchantPromotionRequestOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<null>(productDiscountPath(productId),
      buildOptions({ apiBase: options.apiBase, method: 'DELETE', signal: options.signal })),
    'api.commerce.cancelProductDiscount'
  )
}
