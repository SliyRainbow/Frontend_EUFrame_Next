import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import type { MerchantApplication } from '../model/merchant-application'

export interface MerchantApplicationRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

const BASE_PATH = '/api/v1/commerce/merchants/applications'

/**
 * 取自己最近一次入驻申请。
 *
 * <p>从未申请过时后端返回 `data: null` 而不是 404——「还没申请」是正常状态，
 * 用 404 表达会逼这里把异常当控制流用。</p>
 */
export async function fetchMyMerchantApplication(
  options: MerchantApplicationRequestOptions = {}
): Promise<MerchantApplication | null> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<MerchantApplication | null>(`${BASE_PATH}/mine`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchMyMerchantApplication'
  )
}

export interface SubmitMerchantApplicationInput {
  shopName: string
  intendedProducts: string
}

export async function submitMerchantApplication(
  input: SubmitMerchantApplicationInput,
  options: MerchantApplicationRequestOptions = {}
): Promise<MerchantApplication> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<MerchantApplication>(BASE_PATH,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: input, signal: options.signal })),
    'api.commerce.submitMerchantApplication'
  )
}

export async function withdrawMerchantApplication(
  applicationId: string,
  options: MerchantApplicationRequestOptions = {}
): Promise<MerchantApplication> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<MerchantApplication>(
      `${BASE_PATH}/${encodeURIComponent(applicationId)}/withdraw`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })),
    'api.commerce.withdrawMerchantApplication'
  )
}
