import { ApiError, buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import {
  mapAfterSale,
  mapAfterSaleDetail,
  type AfterSaleApiView,
  type AfterSaleDetailApiView
} from './afterSaleMapping'
import { mapAfterSalePage, type AfterSalePage, type AfterSalePageApiView } from './afterSale'
import type { AfterSale, AfterSaleDetail, AfterSaleStatus } from '../model/afterSale'
import type { ReturnAddress } from '../model/returnAddress'

/**
 * 店主处理本店的售后：同意、拒绝、确认收到退货，以及查看；还有本店的退货地址。
 *
 * <p>与订单接口一样不接受 merchantId——哪家店由登录者的商户身份决定，别家的售后是 404。
 * 被平台暂停的店仍要答复售后（买家的钱在等着），关闭的店不能（后端 403）；页面看工作台的
 * `canFulfilOrders` 决定给不给操作。平台裁定不在这里，属于管理后台。</p>
 */
export interface MerchantAfterSaleRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

export type { AfterSalePage } from './afterSale'

const BASE_PATH = '/api/v1/commerce/merchant'

function afterSalePath(afterSaleId: string, action?: string): string {
  const path = `${BASE_PATH}/claims/${encodeURIComponent(afterSaleId)}`
  return action ? `${path}/${action}` : path
}

/** 本店的售后，新的在前。status 不传即全部；待答复是 REQUESTED，待确认收到退货是 RETURN_SHIPPED。 */
export async function fetchMerchantAfterSales(
  params: { status?: AfterSaleStatus | null; page: number; size: number },
  options: MerchantAfterSaleRequestOptions = {}
): Promise<AfterSalePage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<AfterSalePageApiView>(`${BASE_PATH}/claims`, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      // 不筛选就不带 status：空串会被后端当成非法状态（与订单列表同一约定）
      query: { status: params.status ?? undefined, page: params.page, size: params.size }
    })),
    'api.commerce.fetchMerchantAfterSales'
  )
  return mapAfterSalePage(page)
}

export async function fetchMerchantAfterSale(
  afterSaleId: string,
  options: MerchantAfterSaleRequestOptions = {}
): Promise<AfterSaleDetail> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const detail = await unwrap(
    () => fetcher<AfterSaleDetailApiView>(afterSalePath(afterSaleId),
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchMerchantAfterSale'
  )
  return mapAfterSaleDetail(detail)
}

/** 本店某张订单的全部售后，新的在前：订单详情据此判断发货是不是被挡着。 */
export async function fetchMerchantOrderAfterSales(
  orderId: string,
  options: MerchantAfterSaleRequestOptions = {}
): Promise<AfterSale[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const list = await unwrap(
    () => fetcher<AfterSaleApiView[]>(`${BASE_PATH}/orders/${encodeURIComponent(orderId)}/claims`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchMerchantOrderAfterSales'
  )
  return list.map(mapAfterSale)
}

/**
 * 同意。仅退款当场原路退款（积分、余额立刻退完，现金走支付通道、可能还在「退款中」）；
 * 退货退款进入「等买家寄回」，同时把店铺退货地址快照给买家——没设退货地址时 409，
 * 见 {@link isReturnAddressMissingError}。
 */
export async function approveAfterSale(
  afterSaleId: string,
  options: MerchantAfterSaleRequestOptions = {}
): Promise<AfterSale> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const afterSale = await unwrap(
    () => fetcher<AfterSaleApiView>(afterSalePath(afterSaleId, 'approve'),
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })),
    'api.commerce.approveAfterSale'
  )
  return mapAfterSale(afterSale)
}

/** 拒绝：原因必填、买家看得到，可选附带商户私有反证图片；买家可在 7 天内申请平台介入。 */
export async function rejectAfterSale(
  afterSaleId: string,
  note: string,
  options?: MerchantAfterSaleRequestOptions
): Promise<AfterSale>
export async function rejectAfterSale(
  afterSaleId: string,
  note: string,
  evidenceAssetIds: string[],
  options?: MerchantAfterSaleRequestOptions
): Promise<AfterSale>
export async function rejectAfterSale(
  afterSaleId: string,
  note: string,
  evidenceOrOptions?: string[] | MerchantAfterSaleRequestOptions,
  maybeOptions?: MerchantAfterSaleRequestOptions
): Promise<AfterSale> {
  const hasEvidence = Array.isArray(evidenceOrOptions)
  const evidenceAssetIds = hasEvidence ? evidenceOrOptions.filter(Boolean) : undefined
  const options = (hasEvidence ? maybeOptions : evidenceOrOptions) ?? {}
  const body: Record<string, unknown> = { note }
  if (evidenceAssetIds?.length) body.evidenceAssetIds = evidenceAssetIds
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const afterSale = await unwrap(
    () => fetcher<AfterSaleApiView>(afterSalePath(afterSaleId, 'reject'),
      buildOptions({ apiBase: options.apiBase, method: 'POST', body, signal: options.signal })),
    'api.commerce.rejectAfterSale'
  )
  return mapAfterSale(afterSale)
}

/** 确认收到退货：随即原路退款。 */
export async function receiveAfterSaleReturn(
  afterSaleId: string,
  options: MerchantAfterSaleRequestOptions = {}
): Promise<AfterSale> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const afterSale = await unwrap(
    () => fetcher<AfterSaleApiView>(afterSalePath(afterSaleId, 'receipt'),
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })),
    'api.commerce.receiveAfterSaleReturn'
  )
  return mapAfterSale(afterSale)
}

/** 本店的退货地址；还没设时后端给 `data: null`——「还没设」是正常状态，不是错误。 */
export async function fetchReturnAddress(
  options: MerchantAfterSaleRequestOptions = {}
): Promise<ReturnAddress | null> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const address = await unwrap(
    () => fetcher<ReturnAddress | null>(`${BASE_PATH}/returns/address`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchReturnAddress'
  )
  return address ?? null
}

/** 整份替换本店的退货地址。已经同意了的退货不受影响：售后单里存的是同意那一刻的快照。 */
export async function saveReturnAddress(
  address: ReturnAddress,
  options: MerchantAfterSaleRequestOptions = {}
): Promise<ReturnAddress> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ReturnAddress>(`${BASE_PATH}/returns/address`,
      buildOptions({ apiBase: options.apiBase, method: 'PUT', body: address, signal: options.signal })),
    'api.commerce.saveReturnAddress'
  )
}

/**
 * 同意退货退款时店铺还没设退货地址（409 commerce.after_sale.return_address_missing）：
 * 页面据此引导店主去店铺设置填地址。认 messageKey 而不是只认 409——状态不允许同样是 409。
 */
export function isReturnAddressMissingError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 409
    && error.code === 'commerce.after_sale.return_address_missing'
}
