import { ApiError, buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import {
  mapAfterSale,
  mapAfterSaleDetail,
  type AfterSaleApiView,
  type AfterSaleDetailApiView
} from './afterSaleMapping'
import type { AfterSale, AfterSaleDetail, AfterSaleType } from '../model/afterSale'

/**
 * 买家端售后申请、撤回、申请平台介入、退货物流登记与详情查询接口客户端。
 *
 * 售后归属由服务端依据当前登录身份及订单买方校验；前端操作可用性预判见 `model/afterSale.ts`。
 */
export interface AfterSaleRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

/** 与后端 `PageResult` 对齐；页码对外 1 起。 */
export interface AfterSalePage {
  content: AfterSale[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

export type AfterSalePageApiView = Omit<AfterSalePage, 'content'> & { content: AfterSaleApiView[] }

export interface RequestAfterSaleInput {
  orderId: string
  type: AfterSaleType
  /** 必填，至多 AFTER_SALE_TEXT_MAX_LENGTH 字。 */
  reason: string
  /** 可选，最多 6 张私有凭证图片的媒体资产 ID。 */
  evidenceAssetIds?: string[]
}

export interface EscalateAfterSaleInput {
  /** 可选，申诉说明，至多 AFTER_SALE_TEXT_MAX_LENGTH 字。 */
  rebuttalNote?: string | null
  /** 可选，最多 6 张私有凭证图片的媒体资产 ID。 */
  evidenceAssetIds?: string[]
}

export interface ReturnShipmentInput {
  carrier: string
  trackingNo: string
}

const BASE_PATH = '/api/v1/commerce/claims'

function afterSalePath(afterSaleId: string, action?: string): string {
  const path = `${BASE_PATH}/${encodeURIComponent(afterSaleId)}`
  return action ? `${path}/${action}` : path
}

/** 两侧列表共用：id 与金额的字符串化交给 after-sale-mapping。 */
export function mapAfterSalePage(page: AfterSalePageApiView): AfterSalePage {
  return { ...page, content: page.content.map(mapAfterSale) }
}

/** 我的售后，新的在前。 */
export async function fetchMyAfterSales(
  params: { page: number; size: number },
  options: AfterSaleRequestOptions = {}
): Promise<AfterSalePage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<AfterSalePageApiView>(BASE_PATH, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: { page: params.page, size: params.size }
    })),
    'api.commerce.fetchMyAfterSales'
  )
  return mapAfterSalePage(page)
}

/** 售后详情：售后本身、每一步的留痕、发起过的退款。 */
export async function fetchMyAfterSale(
  afterSaleId: string,
  options: AfterSaleRequestOptions = {}
): Promise<AfterSaleDetail> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const detail = await unwrap(
    () => fetcher<AfterSaleDetailApiView>(afterSalePath(afterSaleId),
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchMyAfterSale'
  )
  return mapAfterSaleDetail(detail)
}

/** 这张订单的全部售后，新的在前：订单详情据此显示售后进度、判断还能不能再申请。 */
export async function fetchOrderAfterSales(
  orderId: string,
  options: AfterSaleRequestOptions = {}
): Promise<AfterSale[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const list = await unwrap(
    () => fetcher<AfterSaleApiView[]>(`/api/v1/commerce/orders/${encodeURIComponent(orderId)}/claims`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchOrderAfterSales'
  )
  return list.map(mapAfterSale)
}

/**
 * 申请售后。还没发货的只能仅退款（400 commerce.after_sale.not_shipped）；已有进行中的（409 already_open）、
 * 次数用完（409 too_many）、过了期限（409 window_passed）后端都会拒，后端的 message 本身就是给人看的。
 */
export async function requestAfterSale(
  input: RequestAfterSaleInput,
  options: AfterSaleRequestOptions = {}
): Promise<AfterSale> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const evidenceAssetIds = input.evidenceAssetIds?.filter(Boolean)
  const body: Record<string, unknown> = {
    // orderId 照字符串送：Long 可能超出 2^53，后端会把十进制字符串转成数字
    orderId: input.orderId,
    type: input.type,
    reason: input.reason
  }
  if (evidenceAssetIds?.length) body.evidenceAssetIds = evidenceAssetIds
  const afterSale = await unwrap(
    () => fetcher<AfterSaleApiView>(BASE_PATH, buildOptions({
      apiBase: options.apiBase,
      method: 'POST',
      body,
      signal: options.signal
    })),
    'api.commerce.requestAfterSale'
  )
  return mapAfterSale(afterSale)
}

/** 撤回：退款开始之前都行，已经把货寄出去的不行。 */
export async function withdrawAfterSale(
  afterSaleId: string,
  options: AfterSaleRequestOptions = {}
): Promise<AfterSale> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const afterSale = await unwrap(
    () => fetcher<AfterSaleApiView>(afterSalePath(afterSaleId, 'withdraw'),
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })),
    'api.commerce.withdrawAfterSale'
  )
  return mapAfterSale(afterSale)
}

function isEscalateInput(value: EscalateAfterSaleInput | AfterSaleRequestOptions | undefined): value is EscalateAfterSaleInput {
  return Boolean(value && ('rebuttalNote' in value || 'evidenceAssetIds' in value))
}

/** 不同意店主的拒绝，申请平台介入（拒绝后 7 天内）；可附带申诉说明与私有凭证图片。 */
export async function escalateAfterSale(
  afterSaleId: string,
  options?: AfterSaleRequestOptions
): Promise<AfterSale>
export async function escalateAfterSale(
  afterSaleId: string,
  input: EscalateAfterSaleInput,
  options?: AfterSaleRequestOptions
): Promise<AfterSale>
export async function escalateAfterSale(
  afterSaleId: string,
  inputOrOptions?: EscalateAfterSaleInput | AfterSaleRequestOptions,
  maybeOptions?: AfterSaleRequestOptions
): Promise<AfterSale> {
  const hasInput = maybeOptions !== undefined || isEscalateInput(inputOrOptions)
  const input = hasInput ? (inputOrOptions as EscalateAfterSaleInput | undefined) : undefined
  const options = (hasInput ? maybeOptions : inputOrOptions as AfterSaleRequestOptions | undefined) ?? {}
  const trimmedNote = input?.rebuttalNote?.trim()
  const evidenceAssetIds = input?.evidenceAssetIds?.filter(Boolean)
  const body: Record<string, unknown> = {}
  if (trimmedNote) body.rebuttalNote = trimmedNote
  if (evidenceAssetIds?.length) body.evidenceAssetIds = evidenceAssetIds
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const afterSale = await unwrap(
    () => fetcher<AfterSaleApiView>(afterSalePath(afterSaleId, 'escalate'),
      buildOptions({
        apiBase: options.apiBase,
        method: 'POST',
        body: Object.keys(body).length ? body : undefined,
        signal: options.signal
      })),
    'api.commerce.escalateAfterSale'
  )
  return mapAfterSale(afterSale)
}

/** 寄回退货：登记承运商与运单号。 */
export async function shipAfterSaleReturn(
  afterSaleId: string,
  input: ReturnShipmentInput,
  options: AfterSaleRequestOptions = {}
): Promise<AfterSale> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const afterSale = await unwrap(
    () => fetcher<AfterSaleApiView>(afterSalePath(afterSaleId, 'shipment'), buildOptions({
      apiBase: options.apiBase,
      method: 'POST',
      body: { carrier: input.carrier, trackingNo: input.trackingNo },
      signal: options.signal
    })),
    'api.commerce.shipAfterSaleReturn'
  )
  return mapAfterSale(afterSale)
}

/**
 * 售后的状态已经变了（409）：已有进行中的、次数用完、过了期限、状态不允许这一步……
 * 页面上的按钮是按旧状态画的，调用方据此重拉。认 409 而不细分 messageKey：每一种都是「页面过时了」。
 */
export function isAfterSaleConflict(error: unknown): boolean {
  return error instanceof ApiError && error.status === 409
}
