/**
 * 店主资金页的展示辅助。
 *
 * 钉住：金额只经 formatMoneyAmount（查不到写「—」，不说成「¥0.00」）；到账账户只露打码后的样子；
 * 提现走过的每一步按状态说（打款、驳回、撤回各一句，没走到的不列）；抽成比例在十进制字符串上移小数点；
 * 「全部提现」填的是补足分位的十进制字符串。
 */
import { useI18n } from '#imports'
import {
  commissionRateLabel,
  fullWithdrawalAmount,
  maskedAccountLabel,
  moneyLabel,
  pointsLabel,
  withdrawalMoments,
  withdrawalStatusLabel,
  withdrawalStatusTone
} from '../../app/features/commerce/presentation/merchant-finance'

const { t } = useI18n()

describe('merchant finance presentation', () => {
  it('writes money without floating point and never turns a missing figure into zero', () => {
    expect(moneyLabel('275', t)).toBe('¥275.00')
    expect(moneyLabel('79.8', t)).toBe('¥79.80')
    expect(moneyLabel(null, t)).toBe('—')
    expect(pointsLabel(600, t)).toBe('600 积分')
  })

  it('shows only the masked account, with the bank for a bank card', () => {
    expect(maskedAccountLabel('ALIPAY', '**** 6789', null, t)).toBe('支付宝 **** 6789')
    expect(maskedAccountLabel('BANK_CARD', '**** 1234', '招商银行', t)).toBe('银行卡 · 招商银行 **** 1234')
  })

  it('names every withdrawal status and gives each a tone', () => {
    const statuses = ['REQUESTED', 'PROCESSING', 'PAID', 'REJECTED', 'CANCELLED'] as const
    expect(statuses.map(status => withdrawalStatusLabel(status, t))).toEqual(['排队中', '打款中', '已打款', '已驳回', '已撤回'])
    for (const status of statuses) expect(withdrawalStatusTone(status)).not.toBe('')
  })

  it('lists only the steps a withdrawal has been through, closing with what actually happened', () => {
    const requested = { requestedAt: '2026-10-03T08:00:00Z', processingAt: null, closedAt: null }
    expect(withdrawalMoments({ ...requested, status: 'REQUESTED' }).map(moment => moment.key)).toEqual(['requested'])
    expect(withdrawalMoments({ ...requested, status: 'CANCELLED', closedAt: '2026-10-03T09:00:00Z' }).map(moment => moment.key))
      .toEqual(['requested', 'cancelled'])
    // 排队时直接驳回：没有「开始打款」这一步
    expect(withdrawalMoments({ ...requested, status: 'REJECTED', closedAt: '2026-10-03T09:00:00Z' }).map(moment => moment.key))
      .toEqual(['requested', 'rejected'])

    const paid = withdrawalMoments({
      status: 'PAID', requestedAt: '2026-10-03T08:00:00Z', processingAt: '2026-10-03T09:00:00Z', closedAt: '2026-10-03T10:00:00Z'
    })
    expect(paid.map(moment => moment.key)).toEqual(['requested', 'processing', 'paid'])
    expect(paid.map(moment => t(moment.labelKey, { time: 'T' }))).toEqual(['申请于 T', '开始打款于 T', '打款于 T'])
  })

  it('moves the decimal point of the commission rate instead of multiplying a float', () => {
    expect(commissionRateLabel('0.05', t)).toBe('抽成 5%')
    expect(commissionRateLabel('0.0700', t)).toBe('抽成 7%')
    expect(commissionRateLabel('0.125', t)).toBe('抽成 12.5%')
    expect(commissionRateLabel(null, t)).toBeNull()
  })

  it('fills "withdraw all" with the whole amount, cents included', () => {
    expect(fullWithdrawalAmount('275')).toBe('275.00')
    expect(fullWithdrawalAmount('1234.5')).toBe('1234.50')
  })
})
