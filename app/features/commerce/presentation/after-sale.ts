import { formatMoneyAmount } from '../../../utils/amount'
import type { AfterSale, AfterSaleDetail, AfterSaleStatus } from '../model/after-sale'
import type { Order, OrderActor, PaymentMethod } from '../model/order'

/**
 * 售后的展示辅助：退多少、怎么退、这一步的期限说明、状态徽标的语气。
 *
 * <p>只管「怎么说」，不管「能不能做」——按钮该不该亮只看 model/after-sale.ts 的判定函数。
 * 买家与店主两侧共用，措辞的视角由各自的 i18n 前缀区分。</p>
 */

type Translate = (key: string, values?: Record<string, unknown>) => string

/** 售后看的是谁的视角：决定状态名与说明用哪一套措辞（买家「等待店主处理」，店主「待答复」）。 */
export type AfterSalePerspective = 'buyer' | 'merchant'

/** 一笔要退的钱或积分：积分付的单退积分（amount 为 null），余额与在线支付的单退钱。 */
export interface RefundValue {
  amount: string | null
  points: number
}

/** 售后单上的应退：后端算好的整单金额或积分。 */
export function afterSaleRefundValue(afterSale: Pick<AfterSale, 'refundAmount' | 'refundPoints'>): RefundValue {
  return { amount: afterSale.refundAmount, points: afterSale.refundPoints }
}

/**
 * 还没申请时、给申请对话框看的应退：与后端同一口径——整单退，积分付的退全部积分，
 * 余额与在线支付付的退全部现金。真正退多少以后端的售后单为准。
 */
export function orderRefundValue(order: Pick<Order, 'paymentMethod' | 'totalAmount' | 'totalPoints'>): RefundValue {
  return order.paymentMethod === 'POINTS'
    ? { amount: null, points: order.totalPoints }
    : { amount: order.totalAmount, points: 0 }
}

/** 「¥79.80」或「300 积分」。 */
export function refundValueLabel(value: RefundValue, t: Translate): string {
  return value.amount !== null
    ? t('pages.market.card.money', { amount: formatMoneyAmount(value.amount) })
    : t('pages.market.card.points', { points: value.points })
}

/**
 * 钱怎么退回去（原路退回）：积分退回积分账户、余额退回余额、在线支付退回原付款账户。
 * 买家看「退回到你的……」，店主看「退回买家的……」。
 */
export function refundRouteLabel(method: PaymentMethod, perspective: AfterSalePerspective, t: Translate): string {
  const prefix = perspective === 'buyer' ? 'pages.afterSales.refund.route' : 'merchant.afterSales.refundRoute'
  return t(`${prefix}.${method.toLowerCase()}`)
}

/** 一句完整的说明：「退回 ¥79.80 到你的余额」之类，申请对话框与详情页共用。 */
export function refundExplanation(method: PaymentMethod, value: RefundValue, t: Translate): string {
  return t(`pages.afterSales.refund.explain.${method.toLowerCase()}`, {
    amount: value.amount === null ? '—' : formatMoneyAmount(value.amount),
    points: value.points
  })
}

/** 状态名：两侧各一套措辞。 */
export function afterSaleStatusLabel(status: AfterSaleStatus, perspective: AfterSalePerspective, t: Translate): string {
  const prefix = perspective === 'buyer' ? 'pages.afterSales.status' : 'merchant.afterSales.status'
  return t(`${prefix}.${status.toLowerCase()}`)
}

/** 这一步在等谁、接下来会怎样（不含期限）。 */
export function afterSaleStatusHint(status: AfterSaleStatus, perspective: AfterSalePerspective, t: Translate): string {
  const prefix = perspective === 'buyer' ? 'pages.afterSales.statusHint' : 'merchant.afterSales.statusHint'
  return t(`${prefix}.${status.toLowerCase()}`)
}

/** 有期限的几步：过了期限系统按规则推进（视为同意、关闭、视为收到），说明里要写明。 */
const DEADLINE_STATUSES: ReadonlySet<AfterSaleStatus> = new Set(['REQUESTED', 'REJECTED', 'AWAITING_RETURN', 'RETURN_SHIPPED'])

/**
 * 这一步的期限说明：「店主需在 10/05 08:00 前处理，逾期未处理将视为同意」之类；
 * 这一步不等人、或后端没给期限时为 null。
 */
export function afterSaleDeadlineHint(
  afterSale: Pick<AfterSale, 'status' | 'dueAt'>,
  perspective: AfterSalePerspective,
  locale: string,
  t: Translate
): string | null {
  if (!afterSale.dueAt || !DEADLINE_STATUSES.has(afterSale.status)) return null
  const due = formatAfterSaleTime(afterSale.dueAt, locale)
  if (due === '—') return null
  const prefix = perspective === 'buyer' ? 'pages.afterSales.deadline' : 'merchant.afterSales.deadline'
  return t(`${prefix}.${afterSale.status.toLowerCase()}`, { due })
}

export function formatAfterSaleTime(iso: string | null, locale: string): string {
  if (!iso) return '—'
  const time = new Date(iso)
  if (!Number.isFinite(time.getTime())) return '—'
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).format(time)
}

/**
 * 状态徽标的语气：等人处理的用琥珀色，退款中用主色，退完了用绿色，被拒用错误色，撤回与关闭中性。
 * 写成 Record<AfterSaleStatus, …>：将来加状态漏了这里编译就会红。
 */
const STATUS_TONES: Record<AfterSaleStatus, string> = {
  REQUESTED: 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]',
  ESCALATED: 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]',
  AWAITING_RETURN: 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]',
  RETURN_SHIPPED: 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]',
  REFUNDING: 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]',
  REFUNDED: 'bg-[var(--md-custom-color-success-container)] text-[var(--md-custom-color-on-success-container)]',
  REJECTED: 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]',
  WITHDRAWN: 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]',
  CLOSED: 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]'
}

export function afterSaleStatusTone(status: AfterSaleStatus): string {
  return STATUS_TONES[status]
}

/**
 * 答复（resolutionNote）是谁写的：店主拒绝的原因、平台驳回的理由，还是系统关闭的说明。
 *
 * <p>后端只下发最后一条答复的文字，作者从留痕里认：先找最后一条写了同样这段话的那一步；
 * 系统逾期关闭时售后单上的说明与留痕措辞不同，退而认「走到当前状态的那一步」是谁做的。
 * 都认不出来时为 null，页面用中性的标题。</p>
 */
export function resolutionAuthor(detail: AfterSaleDetail): OrderActor | null {
  const { afterSale, timeline } = detail
  if (!afterSale.resolutionNote) return null
  const quoted = [...timeline].reverse().find((event) => event.note === afterSale.resolutionNote)
  if (quoted) return quoted.actor
  const arrival = [...timeline].reverse().find((event) => event.to === afterSale.status && event.from !== event.to)
  return arrival?.actor ?? null
}
