import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import {
  mapAfterSale,
  mapAfterSaleDetail,
  type AfterSaleApiView,
  type AfterSaleDetailApiView
} from './afterSaleMapping'
import type { AfterSale, AfterSaleDetail, AfterSaleStatus } from '../model/afterSale'

/**
 * 管理端售后裁定与失败退款重试接口客户端（仅管理员可调用）。
 *
 * 响应映射统一委托 `afterSaleMapping.ts`，确保买家、商户与平台三侧共享一致的 ID 与金额精度归一化。
 */
export interface AdminAfterSaleRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

export interface AdminAfterSalePage {
  content: AfterSale[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

const BASE_PATH = '/api/v1/admin/commerce/claims'

/** 售后单，新的在前。status 不传即全部；等平台裁定的是 ESCALATED。 */
export async function fetchAdminAfterSales(
  params: { status?: AfterSaleStatus | null; page: number; size: number },
  options: AdminAfterSaleRequestOptions = {}
): Promise<AdminAfterSalePage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<Omit<AdminAfterSalePage, 'content'> & { content: AfterSaleApiView[] }>(BASE_PATH, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      // 不传 status 即不筛选：buildOptions 会丢掉 undefined
      query: { status: params.status ?? undefined, page: params.page, size: params.size }
    })),
    'api.commerce.fetchAdminAfterSales'
  )
  return { ...page, content: page.content.map(mapAfterSale) }
}

/** 售后详情：售后本身、每一步的留痕（先发生的在前）、发起过的退款（新的在前）。 */
export async function fetchAdminAfterSale(
  afterSaleId: string,
  options: AdminAfterSaleRequestOptions = {}
): Promise<AfterSaleDetail> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const detail = await unwrap(
    () => fetcher<AfterSaleDetailApiView>(`${BASE_PATH}/${encodeURIComponent(afterSaleId)}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchAdminAfterSale'
  )
  return mapAfterSaleDetail(detail)
}

/**
 * 支持买家。说明可以不写：不写就不带请求体（后端的请求体是可选的），写了才带 `{note}`。
 */
export async function upholdAfterSale(
  afterSaleId: string,
  note: string | null | undefined,
  options: AdminAfterSaleRequestOptions = {}
): Promise<AfterSale> {
  const text = note?.trim()
  return post(afterSaleId, 'uphold', text ? { note: text } : undefined, options, 'api.commerce.upholdAfterSale')
}

/** 驳回：售后关闭。理由必填，写给买家。 */
export async function denyAfterSale(
  afterSaleId: string,
  note: string,
  options: AdminAfterSaleRequestOptions = {}
): Promise<AfterSale> {
  return post(afterSaleId, 'deny', { note }, options, 'api.commerce.denyAfterSale')
}

/**
 * 退款没退成（通道拒绝、未配置），修好原因后重新发起。
 * 售后不在退款中、或已有一笔结果不明 / 处理中 / 已退回的退款时后端回 409——结果不明的必须先人工核对。
 */
export async function retryAfterSaleRefund(
  afterSaleId: string,
  options: AdminAfterSaleRequestOptions = {}
): Promise<AfterSale> {
  return post(afterSaleId, 'refund/retry', undefined, options, 'api.commerce.retryAfterSaleRefund')
}

/** 三个处置动作的形状一致（POST 到子路径、回售后视图），抽出来免得写三遍。 */
async function post(
  afterSaleId: string,
  action: string,
  body: Record<string, string> | undefined,
  options: AdminAfterSaleRequestOptions,
  operation: string
): Promise<AfterSale> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const view = await unwrap(
    () => fetcher<AfterSaleApiView>(`${BASE_PATH}/${encodeURIComponent(afterSaleId)}/${action}`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body, signal: options.signal })),
    operation
  )
  return mapAfterSale(view)
}
