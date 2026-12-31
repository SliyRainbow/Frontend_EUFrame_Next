/**
 * 系统商城共用的钱包标价（仅积分）：收哪几种付法、确认价怎么写、积分够不够（精确比较，不经浮点），以及价格、时长、有效期怎么写。
 */
import { canAfford, confirmedPriceOf, paymentMethodsOf, type WalletPriced } from '../../app/features/wallet-pay/model/walletPrice'
import { durationLabel, expiryLabel, fundsLabel, priceLabel, priceSummary } from '../../app/features/wallet-pay/presentation/walletPrice'
import { useI18n } from '#imports'

function priced(overrides: Partial<WalletPriced> = {}): WalletPriced {
  return { pricePoints: 500, ...overrides }
}

describe('system shop wallet price', () => {
  const { t } = useI18n()

  it('lists the accepted payment methods', () => {
    expect(paymentMethodsOf(priced())).toEqual(['POINTS'])
    expect(paymentMethodsOf(priced({ pricePoints: null }))).toEqual([])
  })

  it('writes the confirmed price the way the backend compares it', () => {
    expect(confirmedPriceOf(priced(), 'POINTS')).toBe('500')
    expect(confirmedPriceOf(priced({ pricePoints: null }), 'POINTS')).toBeNull()
  })

  it('compares the wallet to the price exactly', () => {
    expect(canAfford(priced(), 'POINTS', { points: 499 })).toBe(false)
    expect(canAfford(priced(), 'POINTS', { points: 500 })).toBe(true)
    expect(canAfford(priced(), 'POINTS', { points: '499' })).toBe(false)
    expect(canAfford(priced(), 'POINTS', { points: '500' })).toBe(true)
    expect(canAfford(priced(), 'POINTS', { points: '9223372036854775807' })).toBe(true)
    // 不收的付法一律不够
    expect(canAfford(priced({ pricePoints: null }), 'POINTS', { points: 99999 })).toBe(false)
  })

  it('labels prices, funds, durations and validity', () => {
    expect(priceLabel(priced(), 'POINTS', t)).toBe('500 积分')
    expect(priceSummary(priced(), t)).toBe('500 积分')
    expect(priceSummary(priced({ pricePoints: null }), t)).toBe('')
    expect(fundsLabel({ points: 300 }, 'POINTS', t)).toBe('现有 300 积分')
    expect(durationLabel(null, t)).toBe('永久')
    expect(durationLabel(30, t)).toBe('30 天')
    expect(expiryLabel(null, true, 'zh-CN', t)).toBe('永久有效')
    expect(expiryLabel('2026-11-04T08:00:00Z', false, 'zh-CN', t)).toBe('已于 2026/11/04 过期')
  })
})
