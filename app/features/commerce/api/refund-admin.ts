import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { mapRefund, type RefundApiView } from './after-sale-mapping'
import type { Refund, RefundStatus } from '../model/after-sale'

/**
 * 管理后台的退款核对接口：没退成的、不知道退没退成的退款在这里处理，没能入账的现金也在这里手动退回。
 *
 * <p><strong>结果不明的退款绝不能直接重退。</strong>易支付的退款接口不认我们的退款单号，
 * 同一笔钱请求两次，通道未必拦得住；平台必须先到通道后台按通道流水号（channelTradeNo）核对，
 * 再用 {@link resolveRefund} 记下结论。只给管理员。</p>
 */
export interface AdminRefundRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

/** 待人工处理的两种：UNKNOWN 结果不明（最要紧，钱可能已经退了也可能没有），FAILED 没退成（钱没动）。 */
export type ManualRefundStatus = Extract<RefundStatus, 'UNKNOWN' | 'FAILED'>

export interface AdminRefundPage {
  content: Refund[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

export interface ResolveRefundInput {
  /** true：钱已退回（含已在通道后台手工退掉的）；false：确实没退。 */
  refunded: boolean
  /** 核对了什么、结论的依据，必填。 */
  note: string
}

const BASE_PATH = '/api/admin/commerce/refunds'

/** 待人工处理的退款，先到的在前。 */
export async function fetchAdminRefunds(
  params: { status: ManualRefundStatus; page: number; size: number },
  options: AdminRefundRequestOptions = {}
): Promise<AdminRefundPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<Omit<AdminRefundPage, 'content'> & { content: RefundApiView[] }>(BASE_PATH, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: { status: params.status, page: params.page, size: params.size }
    })),
    'api.commerce.fetchAdminRefunds'
  )
  return { ...page, content: page.content.map(mapRefund) }
}

/**
 * 记下人工核对的结论。记为已退：售后与订单随之办结（或那笔没能入账的收款记为已退回）；
 * 记为没退：之后可以重新发起。结果不明的两种都能记，没退成的只能记「已退」。
 * 这笔钱后来又发起过退款时后端回 409（commerce.refund.superseded）。
 */
export async function resolveRefund(
  refundId: string,
  input: ResolveRefundInput,
  options: AdminRefundRequestOptions = {}
): Promise<Refund> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const view = await unwrap(
    () => fetcher<RefundApiView>(`${BASE_PATH}/${encodeURIComponent(refundId)}/resolve`, buildOptions({
      apiBase: options.apiBase,
      method: 'POST',
      body: { refunded: input.refunded, note: input.note },
      signal: options.signal
    })),
    'api.commerce.resolveRefund'
  )
  return mapRefund(view)
}

/**
 * 手动退回一笔收到了却没能入账的现金。系统每 5 分钟会自动退回从没退过的；
 * 只有自动退回失败、并且核对清楚之后才需要手动。返回这次发起的退款（可能当场就有结论）。
 * 已经退回、不需要退、或已有一笔退款在处理（结果不明的要先核对）时后端回 409。
 */
export async function returnUnappliedPayment(
  payNo: string,
  options: AdminRefundRequestOptions = {}
): Promise<Refund> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const view = await unwrap(
    () => fetcher<RefundApiView>(`${BASE_PATH}/unapplied-payments/${encodeURIComponent(payNo)}`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })),
    'api.commerce.returnUnappliedPayment'
  )
  return mapRefund(view)
}
