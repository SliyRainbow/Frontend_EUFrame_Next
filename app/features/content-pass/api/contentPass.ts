import { ApiError, buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeAmount, type ApiAmount } from '../../../utils/amount'
import { normalizeId, type ApiId } from '../../../utils/id'
import type { WalletPaymentMethod } from '../../wallet-pay/model/walletPrice'
import type {
  MyPass,
  PassChange,
  PassOverview,
  PassPlanOffer,
  PassPurchaseReceipt,
  PassRating,
  UnavailableReason
} from '../model/contentPass'

/**
 * 用户中心的内容通行证：看自己的通行证与每一档套餐买下会怎样，用钱包买下。
 *
 * <p>只认登录身份：接口不接受 userId。</p>
 */
export interface ContentPassRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

interface PlanOfferApiView {
  id: ApiId
  name: string
  description: string | null
  rating: PassRating
  durationDays: number | null
  pricePoints: number | null
  priceAmount: ApiAmount
  ageAttestationRequired: boolean
  change: PassChange | null
  currentExpiresAt: string | null
  resultingExpiresAt: string | null
  shortensCurrent: boolean
  unavailableReason: UnavailableReason | null
}

interface PassOverviewApiView {
  pass: MyPass | null
  plans: PlanOfferApiView[]
}

interface PassPurchaseReceiptApiView {
  purchaseNo: string
  planId: ApiId
  rating: PassRating
  change: PassChange
  paymentMethod: WalletPaymentMethod
  paidPoints: number | null
  paidAmount: ApiAmount
  expiresAt: string | null
}

export interface PassPurchaseInput {
  planId: string
  paymentMethod: WalletPaymentMethod
  /** 买家看到的价钱：积分付是积分数，余额付是元 */
  confirmedPrice: string
  /** 看过「升级后会更早到期」的提示并同意 */
  acceptShorterPass: boolean
  /** 声明已满 18 周岁 */
  ageAttested: boolean
  /** 同一次购买的重试必须带同一个键 */
  idempotencyKey: string
}

const BASE_PATH = '/api/v1/me/pass'

function mapPlanOffer(view: PlanOfferApiView): PassPlanOffer {
  return {
    id: normalizeId(view.id, 'content pass plan id'),
    name: view.name,
    description: view.description ?? null,
    rating: view.rating,
    durationDays: view.durationDays ?? null,
    pricePoints: view.pricePoints ?? null,
    priceAmount: normalizeAmount(view.priceAmount),
    ageAttestationRequired: view.ageAttestationRequired,
    change: view.change ?? null,
    currentExpiresAt: view.currentExpiresAt ?? null,
    resultingExpiresAt: view.resultingExpiresAt ?? null,
    shortensCurrent: view.shortensCurrent,
    unavailableReason: view.unavailableReason ?? null
  }
}

/** 自己的通行证，以及每一档在卖的套餐买下会怎样。 */
export async function fetchPassOverview(options: ContentPassRequestOptions = {}): Promise<PassOverview> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const overview = await unwrap(
    () => fetcher<PassOverviewApiView>(BASE_PATH, buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.contentPass.fetchOverview'
  )
  return { pass: overview.pass ?? null, plans: overview.plans.map(mapPlanOffer) }
}

/** 用钱包买下一档套餐（或续期、升级）。扣多少由后端按标价决定。 */
export async function purchasePass(
  input: PassPurchaseInput,
  options: ContentPassRequestOptions = {}
): Promise<PassPurchaseReceipt> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const receipt = await unwrap(
    () => fetcher<PassPurchaseReceiptApiView>(`${BASE_PATH}/purchases`, buildOptions({
      apiBase: options.apiBase,
      method: 'POST',
      body: {
        planId: input.planId,
        paymentMethod: input.paymentMethod,
        confirmedPrice: input.confirmedPrice,
        acceptShorterPass: input.acceptShorterPass,
        ageAttested: input.ageAttested
      },
      headers: { 'Idempotency-Key': input.idempotencyKey },
      signal: options.signal
    })),
    'api.contentPass.purchase'
  )
  return {
    purchaseNo: receipt.purchaseNo,
    planId: normalizeId(receipt.planId, 'content pass plan id'),
    rating: receipt.rating,
    change: receipt.change,
    paymentMethod: receipt.paymentMethod,
    paidPoints: receipt.paidPoints ?? null,
    paidAmount: normalizeAmount(receipt.paidAmount),
    expiresAt: receipt.expiresAt ?? null
  }
}

/**
 * 后端说页面看到的已经过时了（409）：价格变了、手上的通行证变了（另一处刚买过、被管理员调整过）。
 * 一分没扣；调用方重新拿一遍，请买家看过最新的再买。
 */
export function isStalePassOfferError(error: unknown): boolean {
  if (!(error instanceof ApiError) || error.status !== 409) return false
  return error.code === 'content_pass.price_changed'
    || error.code === 'content_pass.plan_retired'
    || error.code === 'content_pass.shorter_pass_unconfirmed'
    || error.code === 'content_pass.already_permanent'
    || error.code === 'content_pass.higher_rating_held'
    || error.code === 'content_pass.permanent_lower_held'
    || error.code === 'content_pass.renewal_limit'
}
