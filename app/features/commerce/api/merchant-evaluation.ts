import { buildOptions, getDefaultFetcher, unwrap } from '../../../services/http'
import type { EvaluationReplyFilter, PublicEvaluation } from '../model/evaluation'
import {
  mapPublicEvaluation,
  type EvaluationPage,
  type EvaluationRequestOptions,
  type PublicEvaluationWire
} from './product-evaluation'

/**
 * 商户后台的评价接口：看本店收到的评价、逐条回复。
 *
 * <p>只有回复，没有删除 / 修改 / 屏蔽——商户对评价只有回复权，后端也没有那些端点。
 * 接口不接受 merchantId：看哪家店由登录者的店主身份决定。</p>
 */
const BASE_PATH = '/api/v1/commerce/merchant/evaluations'

export async function fetchMerchantEvaluations(
  request: { replied?: EvaluationReplyFilter, page: number, size: number },
  options: EvaluationRequestOptions = {}
): Promise<EvaluationPage<PublicEvaluation>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<Omit<EvaluationPage<PublicEvaluation>, 'content'> & { content: PublicEvaluationWire[] }>(
      BASE_PATH,
      buildOptions({
        apiBase: options.apiBase,
        signal: options.signal,
        query: { replied: request.replied, page: request.page, size: request.size }
      })),
    'api.commerce.fetchMerchantEvaluations'
  )
  return { ...page, content: page.content.map(mapPublicEvaluation) }
}

/** 回复一条评价。一条评价只能回复一次，写下即定稿。 */
export async function replyEvaluation(
  evaluationId: string,
  content: string,
  options: EvaluationRequestOptions = {}
): Promise<PublicEvaluation> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const wire = await unwrap(
    () => fetcher<PublicEvaluationWire>(`${BASE_PATH}/${encodeURIComponent(evaluationId)}/reply`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: { content }, signal: options.signal })),
    'api.commerce.replyEvaluation'
  )
  return mapPublicEvaluation(wire)
}
