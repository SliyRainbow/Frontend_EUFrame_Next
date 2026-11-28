import { buildOptions, getDefaultFetcher, unwrap } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import type {
  EvaluationModerationFocus,
  EvaluationVisibility,
  ModerationEvaluation
} from '../model/evaluation'
import type { EvaluationPage, EvaluationRequestOptions } from './product-evaluation'

/**
 * 平台处置台的评价接口：列出评价、屏蔽违规评价、解除屏蔽。
 *
 * <p>没有删除与修改：平台对评价只有屏蔽权，改写买家原话比删掉它更糟。</p>
 */
const BASE_PATH = '/api/v1/admin/commerce/evaluations'

type ModerationEvaluationWire = Omit<ModerationEvaluation, 'id' | 'productId' | 'orderLineId' | 'authorUserId' | 'hiddenBy'> & {
  id: ApiId
  productId: ApiId
  orderLineId: ApiId | null
  authorUserId: ApiId
  hiddenBy: ApiId | null
}

function mapModerationEvaluation(wire: ModerationEvaluationWire): ModerationEvaluation {
  return {
    ...wire,
    id: normalizeId(wire.id, 'evaluation id'),
    productId: normalizeId(wire.productId, 'evaluation product id'),
    orderLineId: wire.orderLineId == null ? null : normalizeId(wire.orderLineId, 'evaluation order line id'),
    authorUserId: normalizeId(wire.authorUserId, 'evaluation author id'),
    hiddenBy: wire.hiddenBy == null ? null : normalizeId(wire.hiddenBy, 'evaluation hidden by'),
    imageUrls: wire.imageUrls ?? []
  }
}

export interface AdminEvaluationsQuery {
  visibility?: EvaluationVisibility
  focus?: EvaluationModerationFocus
  keyword?: string
  productId?: string
  authorUserId?: string
  page: number
  size: number
}

export async function fetchAdminEvaluations(
  request: AdminEvaluationsQuery,
  options: EvaluationRequestOptions = {}
): Promise<EvaluationPage<ModerationEvaluation>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const query: Record<string, string | number | undefined> = {
    visibility: request.visibility,
    page: request.page,
    size: request.size
  }
  if (request.focus && request.focus !== 'all') query.focus = request.focus
  if (request.keyword?.trim()) query.keyword = request.keyword.trim()
  if (request.productId?.trim()) query.productId = normalizeId(request.productId, 'evaluation product id')
  if (request.authorUserId?.trim()) query.authorUserId = normalizeId(request.authorUserId, 'evaluation author id')

  const page = await unwrap(
    () => fetcher<Omit<EvaluationPage<ModerationEvaluation>, 'content'> & { content: ModerationEvaluationWire[] }>(
      BASE_PATH,
      buildOptions({
        apiBase: options.apiBase,
        signal: options.signal,
        query
      })),
    'api.commerce.fetchAdminEvaluations'
  )
  return { ...page, content: page.content.map(mapModerationEvaluation) }
}

/** 屏蔽。理由必填：被屏蔽的买家会在自己的订单上看到它。 */
export async function hideEvaluation(
  evaluationId: string,
  reason: string,
  options: EvaluationRequestOptions = {}
): Promise<ModerationEvaluation> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const wire = await unwrap(
    () => fetcher<ModerationEvaluationWire>(`${BASE_PATH}/${encodeURIComponent(evaluationId)}/hide`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: { reason }, signal: options.signal })),
    'api.commerce.hideEvaluation'
  )
  return mapModerationEvaluation(wire)
}

export async function unhideEvaluation(
  evaluationId: string,
  options: EvaluationRequestOptions = {}
): Promise<ModerationEvaluation> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const wire = await unwrap(
    () => fetcher<ModerationEvaluationWire>(`${BASE_PATH}/${encodeURIComponent(evaluationId)}/unhide`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })),
    'api.commerce.unhideEvaluation'
  )
  return mapModerationEvaluation(wire)
}
