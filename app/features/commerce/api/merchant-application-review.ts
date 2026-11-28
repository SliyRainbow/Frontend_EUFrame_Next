import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import type { MerchantApplication, MerchantApplicationStatus } from '../model/merchant-application'

/**
 * 审核台视角的申请：比申请人视角多一个 reviewerUserId。
 *
 * 后端刻意分了两个投影——审核人只下发给后台，透给申请人等于把内部处置
 * 变成可针对个人的对象。这里的类型差异就是那条边界的体现。
 */
export interface MerchantApplicationReviewItem extends MerchantApplication {
  reviewerUserId: string | null
}

/** 与后端 `PageResult` 对齐；页码对外 1 起。 */
export interface MerchantApplicationPage {
  content: MerchantApplicationReviewItem[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

export interface MerchantReviewRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

const BASE_PATH = '/api/v1/admin/commerce/merchants/applications'

export async function fetchMerchantApplications(
  params: { status: MerchantApplicationStatus; page: number; size: number },
  options: MerchantReviewRequestOptions = {}
): Promise<MerchantApplicationPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<MerchantApplicationPage>(BASE_PATH, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: { status: params.status, page: params.page, size: params.size }
    })),
    'api.commerce.fetchMerchantApplications'
  )
}

export async function approveMerchantApplication(
  applicationId: string,
  note: string,
  options: MerchantReviewRequestOptions = {}
): Promise<MerchantApplicationReviewItem> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<MerchantApplicationReviewItem>(
      `${BASE_PATH}/${encodeURIComponent(applicationId)}/approve`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: { note }, signal: options.signal })),
    'api.commerce.approveMerchantApplication'
  )
}

export async function rejectMerchantApplication(
  applicationId: string,
  reason: string,
  options: MerchantReviewRequestOptions = {}
): Promise<MerchantApplicationReviewItem> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<MerchantApplicationReviewItem>(
      `${BASE_PATH}/${encodeURIComponent(applicationId)}/reject`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: { reason }, signal: options.signal })),
    'api.commerce.rejectMerchantApplication'
  )
}
