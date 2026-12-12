import type { PaymentForm } from '../model/paymentForm'
import type { OnlinePaymentChannel } from './paymentChannels'
import type { WalletRechargeStatus } from '../../user/api/wallet'
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeAmount, type ApiAmount } from '../../../utils/amount'
import { normalizeId, type ApiId } from '../../../utils/id'

export type { WalletRechargeStatus }

/** Wallet recharge is settled by verified provider evidence, independently of browser navigation. */
export interface WalletRechargeRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

export interface WalletRecharge {
  payNo: string
  status: WalletRechargeStatus
  amount: string
  paidAt: string | null
}

export interface WalletRechargeCreated {
  payNo: string
  /** Backend-signed POST form; submit values unchanged. */
  payment: PaymentForm
  amount: string
}

const BASE_PATH = '/api/v1/commerce/payments/recharges'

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
  channel: OnlinePaymentChannel,
  options: WalletRechargeRequestOptions = {}
): Promise<WalletRechargeCreated> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const wire = await unwrap(
    () => fetcher<WalletRechargeCreatedWire>(BASE_PATH,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: { amount, channel }, signal: options.signal })),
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
