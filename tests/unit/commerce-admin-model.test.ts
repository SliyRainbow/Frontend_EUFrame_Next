/**
 * 商城后台的判定与换算：与后端逐条对齐的规则只写一处，这里把每条都钉住。
 *
 * - 重新发起退款：售后在退款中、之前每一笔都没退成（RefundExecutor.retry）；有结果不明的绝不给重退；
 * - 核对结论：结果不明的两种都能记，没退成的只能记「已退」（Refund.resolve）；
 * - 店铺状态迁移：ACTIVE ⇄ SUSPENDED，二者都可以关店，关店是终态（MerchantStatus.canBecome）；
 * - 抽成比例换算成百分数不经浮点；
 * - 编辑商品的分类：只给对买家可见的分类，当前分类不可选时预选「不分类」，线上 number id 也认得出。
 */
import type { AfterSale, AfterSaleDetail, AfterSaleEvent, Refund } from '../../app/features/commerce/model/after-sale'
import {
  closingNote,
  hasReturnInfo,
  merchantRejectionNote,
  refundConclusions,
  refundRetryState
} from '../../app/features/commerce/model/after-sale-admin'
import {
  commissionPercent,
  merchantActionRequiresReason,
  merchantCanChangeTier,
  merchantCanClose,
  merchantCanReactivate,
  merchantCanSuspend
} from '../../app/features/commerce/model/merchant-admin'
import type { AdminProductCategory } from '../../app/features/commerce/model/category'
import { assignableCategories, initialCategoryChoice } from '../../app/features/commerce/model/product-category-admin'

function afterSale(overrides: Partial<AfterSale> = {}): AfterSale {
  return {
    id: '501',
    orderId: '42',
    orderNo: 'EU20260922001',
    buyerUserId: '21',
    merchantId: '11',
    merchantName: '夜流的小铺',
    type: 'REFUND_ONLY',
    status: 'REFUNDING',
    reason: '一直没发货',
    resolutionNote: null,
    dueAt: null,
    returnReceiverName: null,
    returnReceiverPhone: null,
    returnReceiverAddress: null,
    returnCarrier: null,
    returnTrackingNo: null,
    returnShippedAt: null,
    paymentMethod: 'CASH',
    refundAmount: '39.9',
    refundPoints: 0,
    createdAt: '2026-09-28T08:00:00Z',
    closedAt: null,
    ...overrides
  }
}

function refund(status: Refund['status'], id = '9001'): Refund {
  return {
    id,
    refundNo: `RF${id}`,
    orderId: '42',
    orderNo: 'EU20260922001',
    afterSaleId: '501',
    payNo: 'PAY1',
    channelTradeNo: 'T1',
    method: 'CASH',
    amount: '39.9',
    points: null,
    status,
    failureReason: null,
    createdAt: '2026-09-30T08:00:00Z',
    finishedAt: null
  }
}

function event(from: AfterSaleEvent['from'], to: AfterSaleEvent['to'], actor: AfterSaleEvent['actor'], note: string | null): AfterSaleEvent {
  return { from, to, actor, actorId: null, note, refundProgress: null, createdAt: '2026-09-28T08:00:00Z' }
}

function detail(sale: AfterSale, timeline: AfterSaleEvent[], refunds: Refund[] = []): AfterSaleDetail {
  return { afterSale: sale, timeline, refunds }
}

describe('refundRetryState', () => {
  it('offers a retry only when every refund so far failed', () => {
    expect(refundRetryState(afterSale(), [refund('FAILED')])).toBe('retry')
    expect(refundRetryState(afterSale(), [refund('FAILED', '2'), refund('FAILED', '1')])).toBe('retry')
  })

  it('never offers a retry while any refund is unknown or still processing', () => {
    expect(refundRetryState(afterSale(), [refund('UNKNOWN')])).toBe('unknown')
    // 结果不明排在最前：哪怕新的一笔没退成，也要先核对那一笔
    expect(refundRetryState(afterSale(), [refund('FAILED', '2'), refund('UNKNOWN', '1')])).toBe('unknown')
    expect(refundRetryState(afterSale(), [refund('PROCESSING')])).toBe('processing')
  })

  it('has nothing to offer outside the refunding step', () => {
    expect(refundRetryState(afterSale({ status: 'REFUNDED' }), [refund('FAILED'), refund('SUCCEEDED', '2')])).toBeNull()
    expect(refundRetryState(afterSale({ status: 'ESCALATED' }), [])).toBeNull()
    expect(refundRetryState(afterSale(), [])).toBeNull()
  })
})

describe('refundConclusions', () => {
  it('lets an unknown refund be recorded either way, a failed one only as refunded', () => {
    expect(refundConclusions({ status: 'UNKNOWN' })).toEqual(['refunded', 'notRefunded'])
    expect(refundConclusions({ status: 'FAILED' })).toEqual(['refunded'])
    expect(refundConclusions({ status: 'SUCCEEDED' })).toEqual([])
    expect(refundConclusions({ status: 'PROCESSING' })).toEqual([])
  })
})

describe('after-sale notes', () => {
  const requested = event(null, 'REQUESTED', 'BUYER', '一直没发货')
  const rejected = event('REQUESTED', 'REJECTED', 'MERCHANT', '已经发货了，单号见订单')

  it('reads the shop rejection from the timeline, even after the platform replaced the resolution note', () => {
    const escalated = afterSale({ status: 'ESCALATED', resolutionNote: '已经发货了，单号见订单' })
    expect(merchantRejectionNote(detail(escalated, [requested, rejected, event('REJECTED', 'ESCALATED', 'BUYER', null)])))
      .toBe('已经发货了，单号见订单')

    const denied = afterSale({ status: 'CLOSED', resolutionNote: '物流显示已签收' })
    const timeline = [requested, rejected, event('REJECTED', 'ESCALATED', 'BUYER', null), event('ESCALATED', 'CLOSED', 'ADMIN', '物流显示已签收')]
    expect(merchantRejectionNote(detail(denied, timeline))).toBe('已经发货了，单号见订单')
    expect(closingNote(detail(denied, timeline))).toEqual({ note: '物流显示已签收', actor: 'ADMIN' })
  })

  it('falls back to the resolution note for an old rejection without a timeline entry', () => {
    expect(merchantRejectionNote(detail(afterSale({ status: 'REJECTED', resolutionNote: '缺货' }), [requested]))).toBe('缺货')
    expect(merchantRejectionNote(detail(afterSale({ status: 'REQUESTED' }), [requested]))).toBeNull()
  })

  it('does not repeat the shop rejection as the closing note when the buyer let the window lapse', () => {
    const lapsed = afterSale({ status: 'CLOSED', resolutionNote: '已经发货了，单号见订单' })
    expect(closingNote(detail(lapsed, [requested, rejected, event('REJECTED', 'CLOSED', 'SYSTEM', null)]))).toBeNull()

    const notReturned = afterSale({ status: 'CLOSED', resolutionNote: '买家未在期限内寄回退货，售后关闭' })
    expect(closingNote(detail(notReturned, [requested, event('AWAITING_RETURN', 'CLOSED', 'SYSTEM', null)])))
      .toEqual({ note: '买家未在期限内寄回退货，售后关闭', actor: 'SYSTEM' })
  })

  it('shows the return section once the shop address or the buyer tracking exists', () => {
    expect(hasReturnInfo(afterSale())).toBe(false)
    expect(hasReturnInfo(afterSale({ returnReceiverName: '夜流' }))).toBe(true)
    expect(hasReturnInfo(afterSale({ returnCarrier: '顺丰' }))).toBe(true)
  })
})

describe('merchant administration rules', () => {
  it('follows ACTIVE ⇄ SUSPENDED with closing from either and nothing after closing', () => {
    expect([merchantCanSuspend('ACTIVE'), merchantCanReactivate('ACTIVE'), merchantCanClose('ACTIVE'), merchantCanChangeTier('ACTIVE')])
      .toEqual([true, false, true, true])
    expect([merchantCanSuspend('SUSPENDED'), merchantCanReactivate('SUSPENDED'), merchantCanClose('SUSPENDED'), merchantCanChangeTier('SUSPENDED')])
      .toEqual([false, true, true, true])
    expect([merchantCanSuspend('CLOSED'), merchantCanReactivate('CLOSED'), merchantCanClose('CLOSED'), merchantCanChangeTier('CLOSED')])
      .toEqual([false, false, false, false])
  })

  it('requires a reason to suspend or close only', () => {
    expect(merchantActionRequiresReason('SUSPEND')).toBe(true)
    expect(merchantActionRequiresReason('CLOSE')).toBe(true)
    expect(merchantActionRequiresReason('REACTIVATE')).toBe(false)
    expect(merchantActionRequiresReason('CHANGE_TIER')).toBe(false)
  })

  it('turns a commission rate into a percentage without floating point', () => {
    expect(commissionPercent('0.0500')).toBe('5')
    expect(commissionPercent('0.05')).toBe('5')
    expect(commissionPercent('0.07')).toBe('7')
    expect(commissionPercent('0.125')).toBe('12.5')
    expect(commissionPercent('0.00375')).toBe('0.375')
    expect(commissionPercent('0')).toBe('0')
    expect(commissionPercent('1')).toBe('100')
    expect(commissionPercent(null)).toBeNull()
    expect(commissionPercent('abc')).toBeNull()
  })
})

describe('product category choice', () => {
  function category(overrides: Partial<AdminProductCategory>): AdminProductCategory {
    return { id: '1', parentId: null, slug: 'c', displayName: '分类', description: null, position: 10, active: true, ...overrides }
  }

  // id 已在接口层（category-admin.ts）统一成字符串，见 commerce-category-admin-api.test.ts
  const all = [
    category({ id: '1', displayName: '周边', position: 10 }),
    category({ id: '2', parentId: '1', displayName: '立牌', position: 10 }),
    category({ id: '3', parentId: '1', displayName: '徽章（停用）', active: false }),
    category({ id: '4', displayName: '旧分类', active: false, position: 20 }),
    category({ id: '5', parentId: '4', displayName: '旧分类的子分类', position: 5 }),
    category({ id: '6', displayName: '书籍', position: 30 })
  ]

  it('offers only categories buyers can see, top level first and then its children', () => {
    expect(assignableCategories(all).map((row) => [row.id, row.depth])).toEqual([['1', 0], ['2', 1], ['6', 0]])
  })

  it('keeps an assignable current category and preselects uncategorised otherwise', () => {
    expect(initialCategoryChoice(all, '2')).toEqual({ value: '2', retired: null, missing: false })
    expect(initialCategoryChoice(all, null)).toEqual({ value: '', retired: null, missing: false })

    const retired = initialCategoryChoice(all, '3')
    expect(retired.value).toBe('')
    expect(retired.retired?.displayName).toBe('徽章（停用）')
    // 自己启用、上级停用了的子分类对买家同样不可见
    expect(initialCategoryChoice(all, '5').retired?.displayName).toBe('旧分类的子分类')
    expect(initialCategoryChoice(all, '99')).toEqual({ value: '', retired: null, missing: true })
  })
})
