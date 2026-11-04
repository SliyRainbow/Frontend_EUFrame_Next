import type { AfterSale, AfterSaleDetail, AfterSaleEvent, Refund } from './after-sale'

/**
 * 售后与退款在管理后台的判定：平台还能对一张售后的退款做什么、人工核对能记哪些结论，
 * 以及售后详情里几段说明从哪里取。
 *
 * <p>与 after-sale.ts 的判定函数同一约定：只回答「按钮该不该亮、该提示什么」，规则与后端
 * `RefundExecutor.retry` / `Refund.resolve` 逐条对齐；后端仍是最终裁判（不满足时回 409）。
 * 只给后台用，所以单独成文件，不往买家、店主共用的 after-sale.ts 里加。</p>
 */

/**
 * 平台对一张售后的退款还能做什么：
 * - `retry`：在退款中，发起过的退款全都没退成（通道拒绝、未配置，钱没动）——修好原因后可以重新发起；
 * - `unknown`：有一笔结果不明——不知道钱退没退，绝不能直接重退，先到退款核对台按通道流水号核对；
 * - `processing`：有一笔还在处理，等它的结论；
 * - `null`：不在退款中，没什么可做的。
 *
 * 后端重新发起的条件是「售后在退款中，且之前每一笔都是 FAILED」，这里是同一条规则。
 */
export type RefundRetryState = 'retry' | 'unknown' | 'processing' | null

export function refundRetryState(afterSale: AfterSale, refunds: readonly Refund[]): RefundRetryState {
  if (afterSale.status !== 'REFUNDING') return null
  if (refunds.some((refund) => refund.status === 'UNKNOWN')) return 'unknown'
  if (refunds.some((refund) => refund.status === 'PROCESSING')) return 'processing'
  return refunds.length > 0 && refunds.every((refund) => refund.status === 'FAILED') ? 'retry' : null
}

/** 人工核对的结论：钱已经退回买家（含在通道后台手工退掉的），或确实没退。 */
export type RefundConclusion = 'refunded' | 'notRefunded'

/**
 * 这笔退款能记哪些结论（与后端 `Refund.resolve` 同一规则）：
 * 结果不明的两种都能记；没退成的只能记「已退」——指已经在通道后台手工退掉了，
 * 「没退」本来就是它现在的状态，不必再记；其余状态不需要人工核对。
 */
export function refundConclusions(refund: Pick<Refund, 'status'>): RefundConclusion[] {
  if (refund.status === 'UNKNOWN') return ['refunded', 'notRefunded']
  if (refund.status === 'FAILED') return ['refunded']
  return []
}

/** 售后的最后一次进入某个状态的那一步（时间线先发生的在前）。 */
function lastStepInto(timeline: readonly AfterSaleEvent[], status: AfterSale['status']): AfterSaleEvent | undefined {
  for (let index = timeline.length - 1; index >= 0; index -= 1) {
    const event = timeline[index]!
    if (event.to === status && event.from !== status) return event
  }
  return undefined
}

/**
 * 店主拒绝的理由。拒绝那一步的留痕就是店主写的原因；`resolutionNote` 在拒绝后、平台驳回前也是它，
 * 但驳回会把它换成平台的理由，所以以时间线为准，找不到时（老数据）才退回 `resolutionNote`。
 */
export function merchantRejectionNote(detail: AfterSaleDetail): string | null {
  const rejected = lastStepInto(detail.timeline, 'REJECTED')
  if (rejected) return rejected.note ?? null
  const { status, resolutionNote } = detail.afterSale
  return status === 'REJECTED' || status === 'ESCALATED' ? resolutionNote : null
}

/**
 * 售后关闭时的说明，以及是谁关的：平台驳回（理由写给买家）、或到期由系统关闭。
 * 店主拒绝后买家没在期限内申请介入而关闭的，说明就是店主的拒绝理由——那已经单独展示过，不再重复一遍。
 */
export function closingNote(detail: AfterSaleDetail): { note: string, actor: AfterSaleEvent['actor'] | null } | null {
  const { status, resolutionNote } = detail.afterSale
  if (status !== 'CLOSED' || !resolutionNote) return null
  const closed = lastStepInto(detail.timeline, 'CLOSED')
  if (closed?.actor !== 'ADMIN' && resolutionNote === merchantRejectionNote(detail)) return null
  return { note: resolutionNote, actor: closed?.actor ?? null }
}

/** 是否有退货信息可看：寄回给谁（同意时的店铺地址快照），或买家登记的物流。 */
export function hasReturnInfo(afterSale: AfterSale): boolean {
  return afterSale.returnReceiverName !== null || afterSale.returnCarrier !== null
}
