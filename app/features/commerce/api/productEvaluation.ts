import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import type {
  EvaluationFilter,
  EvaluationInput,
  EvaluationSummary,
  MyEvaluation,
  PublicEvaluation
} from '../model/evaluation'

/**
 * 商品评价接口：商品页上的汇总与列表（游客可读），以及买家在订单上写评价。
 *
 * <p>写评价挂在订单下面（{@code /orders/{orderId}/lines/{lineId}/evaluation}）：
 * 服务端靠订单行证明"买过"，请求体里没有商品 id——评的是哪件由订单决定，客户端说的不算。</p>
 */
export interface EvaluationRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

/** 与后端 PageResult 对齐；页码对外 1 起。 */
export interface EvaluationPage<T> {
  content: T[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

/** 线上 id 可能是 JSON number：进模型前统一字符串化（同 storefront.ts 的教训）。 */
export type PublicEvaluationWire = Omit<PublicEvaluation, 'id' | 'productId' | 'author'> & {
  id: ApiId
  productId: ApiId
  author: (Omit<NonNullable<PublicEvaluation['author']>, 'userId'> & { userId: ApiId }) | null
}

type MyEvaluationWire = Omit<MyEvaluation, 'id' | 'orderLineId'> & { id: ApiId, orderLineId: ApiId }

type SummaryWire = Omit<EvaluationSummary, 'countByScore'> & {
  /** JSON 的对象键永远是字符串（"1"…"5"），进模型前转成数字键。 */
  countByScore: Record<string, number>
}

/** 商户后台列表返回的也是这份公开视图，共用这一个映射。 */
export function mapPublicEvaluation(wire: PublicEvaluationWire): PublicEvaluation {
  return {
    ...wire,
    id: normalizeId(wire.id, 'evaluation id'),
    productId: normalizeId(wire.productId, 'evaluation product id'),
    imageUrls: wire.imageUrls ?? [],
    author: wire.author == null ? null : { ...wire.author, userId: normalizeId(wire.author.userId, 'evaluation author id') }
  }
}

function mapMyEvaluation(wire: MyEvaluationWire): MyEvaluation {
  return {
    ...wire,
    id: normalizeId(wire.id, 'evaluation id'),
    orderLineId: normalizeId(wire.orderLineId, 'evaluation order line id'),
    imageUrls: wire.imageUrls ?? []
  }
}

function mapSummary(wire: SummaryWire): EvaluationSummary {
  const counts = wire.countByScore ?? {}
  return {
    ...wire,
    countByScore: { 1: counts['1'] ?? 0, 2: counts['2'] ?? 0, 3: counts['3'] ?? 0, 4: counts['4'] ?? 0, 5: counts['5'] ?? 0 }
  }
}

const STOREFRONT_PATH = '/api/v1/commerce/storefront/products'

export async function fetchEvaluationSummary(
  productId: string,
  options: EvaluationRequestOptions = {}
): Promise<EvaluationSummary> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const wire = await unwrap(
    () => fetcher<SummaryWire>(`${STOREFRONT_PATH}/${encodeURIComponent(productId)}/evaluations/summary`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchEvaluationSummary'
  )
  return mapSummary(wire)
}

export async function fetchProductEvaluations(
  productId: string,
  request: { filter?: EvaluationFilter, page: number, size: number },
  options: EvaluationRequestOptions = {}
): Promise<EvaluationPage<PublicEvaluation>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<Omit<EvaluationPage<PublicEvaluation>, 'content'> & { content: PublicEvaluationWire[] }>(
      `${STOREFRONT_PATH}/${encodeURIComponent(productId)}/evaluations`,
      buildOptions({
        apiBase: options.apiBase,
        signal: options.signal,
        query: { filter: request.filter, page: request.page, size: request.size }
      })),
    'api.commerce.fetchProductEvaluations'
  )
  return { ...page, content: page.content.map(mapPublicEvaluation) }
}

const ORDER_PATH = '/api/v1/commerce/orders'

/** 我在这张订单上写过的评价：订单页据此给每一行显示「评价」或「已评价」。 */
export async function fetchMyOrderEvaluations(
  orderId: string,
  options: EvaluationRequestOptions = {}
): Promise<MyEvaluation[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const list = await unwrap(
    () => fetcher<MyEvaluationWire[]>(`${ORDER_PATH}/${encodeURIComponent(orderId)}/evaluations`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchMyOrderEvaluations'
  )
  return (list ?? []).map(mapMyEvaluation)
}

export async function submitEvaluation(
  orderId: string,
  lineId: string,
  input: EvaluationInput,
  options: EvaluationRequestOptions = {}
): Promise<MyEvaluation> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const wire = await unwrap(
    () => fetcher<MyEvaluationWire>(
      `${ORDER_PATH}/${encodeURIComponent(orderId)}/lines/${encodeURIComponent(lineId)}/evaluation`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: input, signal: options.signal })),
    'api.commerce.submitEvaluation'
  )
  return mapMyEvaluation(wire)
}
