/**
 * 售后的展示辅助：退多少、怎么退、这一步的期限怎么说、答复是谁写的。
 *
 * 钉住：应退与后端同一口径（积分付的退积分、其余退钱）；原路退回按付款方式说；
 * 期限只在等人处理的几步出现，买家与店主各说各的；答复的作者从留痕里认，系统关单措辞不同也认得出。
 */
import { useI18n } from '#imports'
import {
  afterSaleDeadlineHint,
  afterSaleStatusLabel,
  formatAfterSaleTime,
  orderRefundValue,
  refundExplanation,
  refundRouteLabel,
  refundValueLabel,
  resolutionAuthor
} from '../../app/features/commerce/presentation/after-sale'
import type { AfterSale, AfterSaleDetail, AfterSaleEvent } from '../../app/features/commerce/model/after-sale'

const { t } = useI18n()
const DUE = '2026-10-05T08:00:00Z'

function afterSale(overrides: Partial<AfterSale> = {}): AfterSale {
  return {
    id: '5', orderId: '9', orderNo: '202610010001', buyerUserId: '21', merchantId: '11', merchantName: '周边小铺',
    type: 'REFUND_ONLY', status: 'REQUESTED', reason: '拍错了', resolutionNote: null, dueAt: DUE,
    returnReceiverName: null, returnReceiverPhone: null, returnReceiverAddress: null, returnCarrier: null,
    returnTrackingNo: null, returnShippedAt: null, paymentMethod: 'BALANCE', refundAmount: '79.8', refundPoints: 0,
    createdAt: '2026-10-01T08:00:00Z', closedAt: null, ...overrides
  }
}

function event(overrides: Partial<AfterSaleEvent>): AfterSaleEvent {
  return { from: 'REQUESTED', to: 'REJECTED', actor: 'MERCHANT', actorId: '11', note: null, refundProgress: null, createdAt: '2026-10-02T08:00:00Z', ...overrides }
}

function detail(sale: AfterSale, timeline: AfterSaleEvent[]): AfterSaleDetail {
  return { afterSale: sale, timeline, refunds: [] }
}

describe('refund wording', () => {
  it('refunds points for a points order and money otherwise, the whole order either way', () => {
    expect(orderRefundValue({ paymentMethod: 'POINTS', totalAmount: '0', totalPoints: 600 })).toEqual({ amount: null, points: 600 })
    expect(orderRefundValue({ paymentMethod: 'CASH', totalAmount: '79.8', totalPoints: 0 })).toEqual({ amount: '79.8', points: 0 })
    expect(refundValueLabel({ amount: '79.8', points: 0 }, t)).toBe('¥79.80')
    expect(refundValueLabel({ amount: null, points: 600 }, t)).toBe('600 积分')
  })

  it('says the money goes back the way it came', () => {
    expect(refundExplanation('POINTS', { amount: null, points: 600 }, t)).toBe('退回 600 积分到你的积分账户')
    expect(refundExplanation('BALANCE', { amount: '79.8', points: 0 }, t)).toBe('退回 ¥79.80 到你的余额')
    expect(refundExplanation('CASH', { amount: '79.8', points: 0 }, t)).toContain('原路退回 ¥79.80 到你付款时用的账户')
    expect(refundRouteLabel('BALANCE', 'merchant', t)).toBe('退回买家的余额')
  })
})

describe('step wording', () => {
  it('names the same status from each side', () => {
    expect(afterSaleStatusLabel('REQUESTED', 'buyer', t)).toBe('等待店主处理')
    expect(afterSaleStatusLabel('REQUESTED', 'merchant', t)).toBe('待答复')
  })

  it('states the deadline and what happens when it passes, only for steps that wait on someone', () => {
    const due = formatAfterSaleTime(DUE, 'zh-CN')
    expect(afterSaleDeadlineHint(afterSale(), 'buyer', 'zh-CN', t)).toBe(`店主需在 ${due} 前处理，逾期未处理将视为同意。`)
    expect(afterSaleDeadlineHint(afterSale(), 'merchant', 'zh-CN', t)).toBe(`请在 ${due} 前答复，逾期未答复将视为同意。`)
    expect(afterSaleDeadlineHint(afterSale({ status: 'AWAITING_RETURN' }), 'buyer', 'zh-CN', t)).toContain('逾期售后将关闭')
    expect(afterSaleDeadlineHint(afterSale({ status: 'RETURN_SHIPPED' }), 'buyer', 'zh-CN', t)).toContain('视为已经收到并退款')
    // 退款中、平台介入中不等人；后端没给期限时也不编一个
    expect(afterSaleDeadlineHint(afterSale({ status: 'REFUNDING' }), 'buyer', 'zh-CN', t)).toBeNull()
    expect(afterSaleDeadlineHint(afterSale({ status: 'ESCALATED', dueAt: null }), 'buyer', 'zh-CN', t)).toBeNull()
    expect(afterSaleDeadlineHint(afterSale({ dueAt: null }), 'buyer', 'zh-CN', t)).toBeNull()
  })
})

describe('resolutionAuthor', () => {
  it('credits a rejection to the shop and a denial to the platform', () => {
    const rejected = afterSale({ status: 'REJECTED', resolutionNote: '商品已拆封' })
    expect(resolutionAuthor(detail(rejected, [event({ note: '商品已拆封' })]))).toBe('MERCHANT')

    const denied = afterSale({ status: 'CLOSED', resolutionNote: '核实后不支持' })
    expect(resolutionAuthor(detail(denied, [
      event({ note: '商品已拆封' }),
      event({ from: 'REJECTED', to: 'ESCALATED', actor: 'BUYER' }),
      event({ from: 'ESCALATED', to: 'CLOSED', actor: 'ADMIN', note: '核实后不支持' })
    ]))).toBe('ADMIN')
  })

  it('still recognises a system closure whose note is worded differently in the timeline', () => {
    const expired = afterSale({ status: 'CLOSED', resolutionNote: '买家未在期限内寄回退货，售后关闭' })
    expect(resolutionAuthor(detail(expired, [
      event({ from: 'REQUESTED', to: 'AWAITING_RETURN' }),
      event({ from: 'AWAITING_RETURN', to: 'CLOSED', actor: 'SYSTEM', note: '买家逾期未寄回退货，售后关闭' })
    ]))).toBe('SYSTEM')
  })

  it('has nothing to credit without a note', () => {
    expect(resolutionAuthor(detail(afterSale(), [event({ from: null, to: 'REQUESTED', actor: 'BUYER' })]))).toBeNull()
  })
})
