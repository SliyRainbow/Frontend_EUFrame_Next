import { buildOptions, getDefaultFetcher, unwrap } from '../../../services/http'
import { normalizeAmount, type ApiAmount } from '../../../utils/amount'
import { normalizeId, type ApiId } from '../../../utils/id'
import type { WalletPriced } from '../../system-shop/model/wallet-price'
import type { PassRating } from '../model/content-pass'
import type { PassPlanDraft } from '../model/plan-form'
import type { ContentPassRequestOptions } from './content-pass'

/**
 * 后台管理内容通行证套餐（仅管理员）：用户中心卖哪几档、各自多少天、多少钱。
 *
 * <p>卖出过的套餐不能删、只能下架（后端 409）。套餐是运营级小数据，不分页。</p>
 */
export interface PassPlan extends WalletPriced {
  id: string
  name: string
  description: string | null
  rating: PassRating
  durationDays: number | null
  listed: boolean
  sortOrder: number
  /** 卖出过几次：大于 0 时只能下架 */
  purchaseCount: number
}

interface PassPlanApiView {
  id: ApiId
  name: string
  description: string | null
  maxRating: PassRating
  durationDays: number | null
  pricePoints: number | null
  priceAmount: ApiAmount
  listed: boolean
  sortOrder: number
  purchaseCount: number
}

const BASE_PATH = '/api/admin/content-pass-plans'

function mapPassPlan(view: PassPlanApiView): PassPlan {
  return {
    id: normalizeId(view.id, 'content pass plan id'),
    name: view.name,
    description: view.description ?? null,
    rating: view.maxRating,
    durationDays: view.durationDays ?? null,
    pricePoints: view.pricePoints ?? null,
    priceAmount: normalizeAmount(view.priceAmount),
    listed: view.listed,
    sortOrder: view.sortOrder,
    purchaseCount: view.purchaseCount
  }
}

function draftBody(draft: PassPlanDraft) {
  return {
    name: draft.name,
    description: draft.description,
    maxRating: draft.rating,
    durationDays: draft.durationDays,
    pricePoints: draft.pricePoints,
    priceAmount: normalizeAmount(draft.priceAmount),
    listed: draft.listed,
    sortOrder: draft.sortOrder
  }
}

export async function fetchPassPlans(options: ContentPassRequestOptions = {}): Promise<PassPlan[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const plans = await unwrap(
    () => fetcher<PassPlanApiView[]>(BASE_PATH, buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.contentPass.fetchPlans'
  )
  return plans.map(mapPassPlan)
}

export async function createPassPlan(draft: PassPlanDraft, options: ContentPassRequestOptions = {}): Promise<PassPlan> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const created = await unwrap(
    () => fetcher<PassPlanApiView>(BASE_PATH, buildOptions({
      apiBase: options.apiBase, method: 'POST', body: draftBody(draft), signal: options.signal
    })),
    'api.contentPass.createPlan'
  )
  return mapPassPlan(created)
}

/** 改名称、分级、时长、价格、上下架。已经卖出的不受影响。 */
export async function updatePassPlan(
  planId: string,
  draft: PassPlanDraft,
  options: ContentPassRequestOptions = {}
): Promise<PassPlan> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const updated = await unwrap(
    () => fetcher<PassPlanApiView>(`${BASE_PATH}/${encodeURIComponent(planId)}`, buildOptions({
      apiBase: options.apiBase, method: 'PUT', body: draftBody(draft), signal: options.signal
    })),
    'api.contentPass.updatePlan'
  )
  return mapPassPlan(updated)
}

/** 只能删没上架、也没卖出过的。 */
export async function deletePassPlan(planId: string, options: ContentPassRequestOptions = {}): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<null>(`${BASE_PATH}/${encodeURIComponent(planId)}`, buildOptions({
      apiBase: options.apiBase, method: 'DELETE', signal: options.signal
    })),
    'api.contentPass.deletePlan'
  )
}
