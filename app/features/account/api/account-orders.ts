import { buildOptions, getDefaultFetcher, unwrap, type SpringPage } from '../../../services/http'
import { mapOrder, type OrderApiView } from '../../commerce/api/order-mapping'
import type { OrderRequestOptions } from '../../commerce/api/order'
import type { Order, OrderStatus } from '../../commerce/model/order'
import { normalizeId, type ApiId } from '../../../utils/id'
import { normalizeAmount, type ApiAmount } from '../../../utils/amount'

export interface PassOrder {
  id: string
  purchaseNo: string
  name: string
  durationDays: number | null
  paymentMethod: 'POINTS' | 'BALANCE' | 'REDEMPTION'
  paidPoints: number | null
  paidAmount: string | null
  expiresAt: string | null
  expiryKnown: boolean
  createdAt: string
}

export type AccountOrder = { id: string; kind: 'SHOP'; order: Order } | { id: string; kind: 'CONTENT_PASS'; pass: PassOrder }
type WirePass = Omit<PassOrder, 'id' | 'paidAmount'> & { id: ApiId; paidAmount: ApiAmount }
type WireOrder = { id: string; kind: 'SHOP'; order: OrderApiView } | { id: string; kind: 'CONTENT_PASS'; pass: WirePass }

/** The server sorts and pages all order kinds together; no per-source page concatenation. */
export async function fetchAccountOrders(params: { page: number; size: number; status?: OrderStatus | null }, options: OrderRequestOptions = {}): Promise<SpringPage<AccountOrder>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(() => fetcher<SpringPage<WireOrder>>('/api/users/me/orders', buildOptions({
    apiBase: options.apiBase, signal: options.signal,
    query: { page: params.page, size: params.size, ...(params.status ? { status: params.status } : {}) }
  })), 'api.commerce.fetchOrders')
  return { ...result, content: result.content.map(row => row.kind === 'SHOP'
    ? { id: row.id, kind: row.kind, order: mapOrder(row.order) }
    : { id: row.id, kind: row.kind, pass: { ...row.pass, id: normalizeId(row.pass.id), paidAmount: normalizeAmount(row.pass.paidAmount) } }) }
}
