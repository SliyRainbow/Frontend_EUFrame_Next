import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeAmount, type ApiAmount } from '../../../utils/amount'
import { normalizeId, type ApiId } from '../../../utils/id'

/**
 * 钱包充值（易支付）。
 *
 * <p>流程：创建充值单拿 payUrl 跳易支付 → 支付完回跳 `/account/wallet?payNo=…`
 * → 主动 sync 查单补单。本地开发时异步通知打不到 localhost，sync 是确认的关键路径。</p>
 */
export interface WalletRechargeRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

export type WalletRechargeStatus = 'CREATED' | 'PAID' | 'REFUNDED' | 'CLOSED' | 'FAILED'

/** 充值单视图。amount 是 BigDecimal 字符串，展示直接用。 */
export interface WalletRecharge {
  payNo: string
  status: WalletRechargeStatus
  amount: string
  paidAt: string | null
}

export interface WalletRechargeCreated {
  payNo: string
  /**
   * 易支付跳转地址（服务端签好名的外链）：原样透传给浏览器跳转——
   * 不解析、不修改、不过 safeUrl。safeUrl 防的是 XSS 注入的不可信输入，
   * 这里的信任边界在后端（网关配置 + 签名），前端只是搬运。
   */
  payUrl: string
  amount: string
}

const BASE_PATH = '/api/commerce/payments/wallet-recharge'

type WalletRechargeWire = Omit<WalletRecharge, 'payNo' | 'amount'> & {
  payNo: ApiId
  amount: ApiAmount
}

type WalletRechargeCreatedWire = Omit<WalletRechargeCreated, 'payNo' | 'amount'> & {
  payNo: ApiId
  amount: ApiAmount
}

function mapRecharge(wire: WalletRechargeWire): WalletRecharge {
  return {
    ...wire,
    payNo: normalizeId(wire.payNo, 'wallet recharge pay no'),
    amount: normalizeAmount(wire.amount) ?? '0'
  }
}

/**
 * 创建充值单。amount 是 BigDecimal 字符串（如 "0.10"）——
 * 金额不过 number，表单校验通过后原样上送。
 */
export async function createWalletRecharge(
  amount: string,
  options: WalletRechargeRequestOptions = {}
): Promise<WalletRechargeCreated> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const wire = await unwrap(
    () => fetcher<WalletRechargeCreatedWire>(BASE_PATH,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: { amount }, signal: options.signal })),
    'api.commerce.createWalletRecharge'
  )
  return {
    ...wire,
    payNo: normalizeId(wire.payNo, 'wallet recharge pay no'),
    amount: normalizeAmount(wire.amount) ?? amount
  }
}

/** 主动查单补单：回跳后靠它确认充值结果。 */
export async function syncWalletRecharge(
  payNo: string,
  options: WalletRechargeRequestOptions = {}
): Promise<WalletRecharge> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const wire = await unwrap(
    () => fetcher<WalletRechargeWire>(`${BASE_PATH}/${encodeURIComponent(payNo)}/sync`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })),
    'api.commerce.syncWalletRecharge'
  )
  return mapRecharge(wire)
}
