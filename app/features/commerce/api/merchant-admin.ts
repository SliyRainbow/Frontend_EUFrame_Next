import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import { normalizeAmount, type ApiAmount } from '../../../utils/amount'
import { mapMerchantFunds, type MerchantFundsApiView } from './settlement-mapping'
import type {
  AdminMerchant,
  MerchantEvent,
  MerchantStatus,
  MerchantTier
} from '../model/merchant-admin'
import type { MerchantFunds } from '../model/settlement'

/**
 * 管理后台的店铺处置接口：查看店铺与它的钱、暂停、恢复、关店、调整抽成分级，以及每家店的处置记录。
 *
 * <p>处置会收回或恢复经营能力、改变平台的抽成，只给管理员。状态迁移：ACTIVE ⇄ SUSPENDED，
 * 二者都可以关店，关店是终态；不允许的迁移后端回 409。</p>
 *
 * <p>线上 id 是 JSON number、抽成比例是 BigDecimal（可能是 number），在这一层归一成字符串。</p>
 */
export interface AdminMerchantRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

export interface AdminMerchantPage {
  content: AdminMerchant[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

export interface ChangeMerchantTierInput {
  tierCode: string
  reason?: string | null
}

type AdminMerchantApiView = Omit<AdminMerchant, 'id' | 'ownerUserId' | 'commissionRate'> & {
  id: ApiId
  ownerUserId: ApiId
  commissionRate: ApiAmount
}

type MerchantEventApiView = Omit<MerchantEvent, 'id' | 'actorUserId'> & { id: ApiId; actorUserId: ApiId }

type MerchantTierApiView = Omit<MerchantTier, 'commissionRate'> & { commissionRate: ApiAmount }

const BASE_PATH = '/api/v1/admin/commerce/merchants'

function mapMerchant(view: AdminMerchantApiView): AdminMerchant {
  return {
    ...view,
    id: normalizeId(view.id, 'merchant id'),
    ownerUserId: normalizeId(view.ownerUserId, 'merchant owner id'),
    ownerAvatarUrl: view.ownerAvatarUrl ?? null,
    commissionRate: normalizeAmount(view.commissionRate)
  }
}

function mapEvent(view: MerchantEventApiView): MerchantEvent {
  return {
    ...view,
    id: normalizeId(view.id, 'merchant event id'),
    actorUserId: normalizeId(view.actorUserId, 'merchant event actor id')
  }
}

function mapTier(view: MerchantTierApiView): MerchantTier {
  return { ...view, commissionRate: normalizeAmount(view.commissionRate) }
}

/** 店铺列表，新开的在前；status 不传即全部。 */
export async function fetchAdminMerchants(
  params: { status?: MerchantStatus | null; page: number; size: number },
  options: AdminMerchantRequestOptions = {}
): Promise<AdminMerchantPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<Omit<AdminMerchantPage, 'content'> & { content: AdminMerchantApiView[] }>(BASE_PATH, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: { status: params.status ?? undefined, page: params.page, size: params.size }
    })),
    'api.commerce.fetchAdminMerchants'
  )
  return { ...page, content: page.content.map(mapMerchant) }
}

/** 可选的抽成分级。 */
export async function fetchMerchantTiers(
  options: AdminMerchantRequestOptions = {}
): Promise<MerchantTier[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const tiers = await unwrap(
    () => fetcher<MerchantTierApiView[]>(`${BASE_PATH}/tiers`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchMerchantTiers'
  )
  return tiers.map(mapTier)
}

export async function fetchAdminMerchant(
  merchantId: string,
  options: AdminMerchantRequestOptions = {}
): Promise<AdminMerchant> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const view = await unwrap(
    () => fetcher<AdminMerchantApiView>(`${BASE_PATH}/${encodeURIComponent(merchantId)}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchAdminMerchant'
  )
  return mapMerchant(view)
}

/** 这家店的处置记录，先发生的在前。 */
export async function fetchMerchantEvents(
  merchantId: string,
  options: AdminMerchantRequestOptions = {}
): Promise<MerchantEvent[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const events = await unwrap(
    () => fetcher<MerchantEventApiView[]>(`${BASE_PATH}/${encodeURIComponent(merchantId)}/events`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchMerchantEvents'
  )
  return events.map(mapEvent)
}

/**
 * 这家店的钱：可提现、提现中、已提现、累计结算所得与抽成、待结算（金额与积分）、累计记给店主的积分。
 * 与店主看到的结算概况同一口径（映射在 settlement-mapping.ts）；账上的金额缺了直接报错，不当成 0。
 */
export async function fetchMerchantFunds(
  merchantId: string,
  options: AdminMerchantRequestOptions = {}
): Promise<MerchantFunds> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const view = await unwrap(
    () => fetcher<MerchantFundsApiView>(`${BASE_PATH}/${encodeURIComponent(merchantId)}/funds`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchMerchantFunds'
  )
  return mapMerchantFunds(view)
}

/** 暂停：商品撤下货架、不接新单、不能改商品；已付款的单仍要发货，售后仍要答复。原因必填，店主看得到。 */
export async function suspendMerchant(
  merchantId: string,
  reason: string,
  options: AdminMerchantRequestOptions = {}
): Promise<AdminMerchant> {
  return post(merchantId, 'suspend', { reason }, options, 'api.commerce.suspendMerchant')
}

/** 恢复经营。原因可以不写：不写就不带请求体（后端的请求体是可选的）。 */
export async function reactivateMerchant(
  merchantId: string,
  reason: string | null | undefined,
  options: AdminMerchantRequestOptions = {}
): Promise<AdminMerchant> {
  const text = reason?.trim()
  return post(merchantId, 'reactivate', text ? { reason: text } : undefined, options, 'api.commerce.reactivateMerchant')
}

/** 关店：终态，不能恢复。原因必填。 */
export async function closeMerchant(
  merchantId: string,
  reason: string,
  options: AdminMerchantRequestOptions = {}
): Promise<AdminMerchant> {
  return post(merchantId, 'close', { reason }, options, 'api.commerce.closeMerchant')
}

/** 调整抽成分级（只对现金成交收取）。原因可空，空的不带。 */
export async function changeMerchantTier(
  merchantId: string,
  input: ChangeMerchantTierInput,
  options: AdminMerchantRequestOptions = {}
): Promise<AdminMerchant> {
  const reason = input.reason?.trim()
  return post(merchantId, 'tier', reason ? { tierCode: input.tierCode, reason } : { tierCode: input.tierCode },
    options, 'api.commerce.changeMerchantTier')
}

/** 四个处置动作的形状一致（POST 到子路径、回店铺视图），抽出来免得写四遍。 */
async function post(
  merchantId: string,
  action: string,
  body: Record<string, string> | undefined,
  options: AdminMerchantRequestOptions,
  operation: string
): Promise<AdminMerchant> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const view = await unwrap(
    () => fetcher<AdminMerchantApiView>(`${BASE_PATH}/${encodeURIComponent(merchantId)}/${action}`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body, signal: options.signal })),
    operation
  )
  return mapMerchant(view)
}
