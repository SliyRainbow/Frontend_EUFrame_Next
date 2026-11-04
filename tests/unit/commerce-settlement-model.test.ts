/**
 * 结算与提现的共享模型：店主与平台各页面的按钮亮不亮只按这里判，与后端规则逐条对齐；
 * 线上的 number id 与金额统一成字符串，账上该有的金额缺了直接报错（不能把「查不到」显示成「没有钱」）。
 */
import { describe, expect, it } from 'vitest'
import {
  mapAdminWithdrawal,
  mapMerchantFunds,
  mapSettlement,
  mapWithdrawalPayout,
  mapWithdrawalPolicy,
  type MerchantFundsApiView
} from '../../app/features/commerce/api/settlement-mapping'
import {
  isWithdrawalPending,
  merchantCanCancelWithdrawal,
  withdrawalAdminState,
  withdrawalAmountProblem,
  withdrawalBlocker,
  type PayoutAccount
} from '../../app/features/commerce/model/settlement'

const ACCOUNT: PayoutAccount = { method: 'ALIPAY', holderName: '张**', accountMask: '**** 6789', bankName: null }
const POLICY = { minAmount: '100' }

describe('who can do what with a withdrawal', () => {
  it('counts queued and in-payment withdrawals as pending', () => {
    expect(isWithdrawalPending('REQUESTED')).toBe(true)
    expect(isWithdrawalPending('PROCESSING')).toBe(true)
    expect(['PAID', 'REJECTED', 'CANCELLED'].some(status => isWithdrawalPending(status as 'PAID'))).toBe(false)
  })

  it('lets the shopkeeper cancel only before the platform starts paying', () => {
    expect(merchantCanCancelWithdrawal({ status: 'REQUESTED' })).toBe(true)
    // 平台在转账：这时撤回、再申请一次，同一笔钱会被打两次
    expect(merchantCanCancelWithdrawal({ status: 'PROCESSING' })).toBe(false)
    expect(merchantCanCancelWithdrawal({ status: 'PAID' })).toBe(false)
  })

  it('leaves a claimed withdrawal to the admin who claimed it', () => {
    expect(withdrawalAdminState({ status: 'REQUESTED', handledBy: null }, '1')).toBe('start')
    expect(withdrawalAdminState({ status: 'PROCESSING', handledBy: '1' }, '1')).toBe('continue')
    expect(withdrawalAdminState({ status: 'PROCESSING', handledBy: '1' }, '2')).toBe('takenByOther')
    expect(withdrawalAdminState({ status: 'PROCESSING', handledBy: '1' }, null)).toBe('takenByOther')
    expect(withdrawalAdminState({ status: 'PAID', handledBy: '1' }, '1')).toBeNull()
  })
})

describe('asking for a withdrawal', () => {
  it('says why the button is off: no account, one already pending, or not enough to reach the minimum', () => {
    expect(withdrawalBlocker(null, { withdrawingAmount: '0', availableAmount: '500' }, POLICY)).toBe('accountMissing')
    expect(withdrawalBlocker(ACCOUNT, { withdrawingAmount: '200', availableAmount: '300' }, POLICY)).toBe('pendingExists')
    expect(withdrawalBlocker(ACCOUNT, { withdrawingAmount: '0', availableAmount: '99.99' }, POLICY)).toBe('belowMinimum')
    expect(withdrawalBlocker(ACCOUNT, { withdrawingAmount: '0', availableAmount: '100' }, POLICY)).toBeNull()
  })

  it('checks the amount like the server: positive with at most two decimals, within the minimum and what is available', () => {
    expect(withdrawalAmountProblem('120.5', '300', POLICY)).toBeNull()
    expect(withdrawalAmountProblem(' 300 ', '300', POLICY)).toBeNull()
    for (const invalid of ['', 'abc', '0', '-5', '100.005', '1e3']) {
      expect(withdrawalAmountProblem(invalid, '300', POLICY)).toBe('invalid')
    }
    expect(withdrawalAmountProblem('99.99', '300', POLICY)).toBe('belowMinimum')
    expect(withdrawalAmountProblem('300.01', '300', POLICY)).toBe('exceedsAvailable')
  })
})

describe('settlement wire mapping', () => {
  const funds: MerchantFundsApiView = {
    settledNetAmount: 475, settledCommissionAmount: 25, settledPoints: 800, settledOrders: 3, pendingAmount: 79.8,
    pendingPoints: 0, withdrawingAmount: 0, withdrawnAmount: 200, availableAmount: 275
  }

  it('turns amounts into strings and refuses a ledger with a missing figure', () => {
    expect(mapMerchantFunds(funds)).toMatchObject({ settledNetAmount: '475', pendingAmount: '79.8', availableAmount: '275' })
    expect(() => mapMerchantFunds({ ...funds, availableAmount: null })).toThrow('available amount')
  })

  it('keeps a points settlement free of money and a money settlement free of points', () => {
    const points = mapSettlement({ id: 1, orderId: 9, orderNo: '202610010001', paymentMethod: 'POINTS', grossAmount: null, shippingAmount: null,
      commissionRate: null, commissionAmount: null, netAmount: null, points: 800, settledAt: '2026-10-10T08:00:00Z' })
    const money = mapSettlement({ id: 2, orderId: 10, orderNo: '202610010002', paymentMethod: 'CASH', grossAmount: 87.8, shippingAmount: 8,
      commissionRate: 0.05, commissionAmount: 3.99, netAmount: 75.81, points: null, settledAt: '2026-10-10T08:00:00Z' })

    expect(points).toMatchObject({ id: '1', orderId: '9', grossAmount: null, netAmount: null, points: 800 })
    expect(money).toMatchObject({ id: '2', shippingAmount: '8', commissionRate: '0.05', netAmount: '75.81', points: null })
  })

  it('maps a payout with its claimed withdrawal and the policy', () => {
    const payout = mapWithdrawalPayout({
      holderName: '张三丰',
      accountNo: '6222020200006789',
      withdrawal: { id: 7, withdrawalNo: 'WD20261020080000ab12cd34', merchantId: 11, merchantName: '周边小铺',
        amount: 200, status: 'PROCESSING', payoutMethod: 'BANK_CARD', accountMask: '**** 6789', bankName: '招商银行',
        requestedAt: '2026-10-20T08:00:00Z', handledBy: 1, processingAt: '2026-10-20T09:00:00Z', closedAt: null,
        paymentReference: null, rejectReason: null }
    })

    expect(payout.accountNo).toBe('6222020200006789')
    expect(payout.withdrawal).toMatchObject({ id: '7', merchantId: '11', handledBy: '1', amount: '200' })
    expect(mapAdminWithdrawal({ ...payout.withdrawal, id: 8, merchantId: 11, handledBy: null, amount: 50 }).handledBy)
      .toBeNull()
    expect(mapWithdrawalPolicy({ minAmount: 100 })).toEqual({ minAmount: '100' })
  })
})
