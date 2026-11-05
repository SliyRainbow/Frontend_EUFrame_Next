/**
 * 系统商城共用的钱包标价：收哪几种付法、确认价怎么写、钱够不够（精确到分，不走浮点），以及价格、时长、有效期怎么写。
 */
import { canAfford, confirmedPriceOf, paymentMethodsOf, type WalletPriced } from '../../app/features/system-shop/model/wallet-price'
import { durationLabel, expiryLabel, fundsLabel, priceLabel, priceSummary } from '../../app/features/system-shop/presentation/wallet-price'
import { useI18n } from '#imports'

function priced(overrides: Partial<WalletPriced> = {}): WalletPriced {
  return { pricePoints: 500, priceAmount: '6.00', ...overrides }
}

describe('system shop wallet price', () => {
  const { t } = useI18n()

  it('lists the accepted payment methods, points first', () => {
    expect(paymentMethodsOf(priced())).toEqual(['POINTS', 'BALANCE'])
    expect(paymentMethodsOf(priced({ pricePoints: null }))).toEqual(['BALANCE'])
    expect(paymentMethodsOf(priced({ priceAmount: null }))).toEqual(['POINTS'])
  })

  it('writes the confirmed price the way the backend compares it', () => {
    expect(confirmedPriceOf(priced(), 'POINTS')).toBe('500')
    expect(confirmedPriceOf(priced(), 'BALANCE')).toBe('6.00')
    expect(confirmedPriceOf(priced({ priceAmount: null }), 'BALANCE')).toBeNull()
  })

  it('compares the wallet to the price exactly', () => {
    expect(canAfford(priced(), 'BALANCE', { points: 0, balance: '6.00' })).toBe(true)
    expect(canAfford(priced(), 'BALANCE', { points: 0, balance: '5.99' })).toBe(false)
    // 0.07 + 0.01 这类边界：字符串精确比较，不经浮点
    expect(canAfford(priced({ priceAmount: '0.08' }), 'BALANCE', { points: 0, balance: '0.08' })).toBe(true)
    expect(canAfford(priced(), 'POINTS', { points: 499, balance: '100' })).toBe(false)
    expect(canAfford(priced(), 'POINTS', { points: 500, balance: '0' })).toBe(true)
    expect(canAfford(priced(), 'POINTS', { points: '499', balance: '0' })).toBe(false)
    expect(canAfford(priced(), 'POINTS', { points: '500', balance: '0' })).toBe(true)
    expect(canAfford(priced(), 'POINTS', { points: '9223372036854775807', balance: '0' })).toBe(true)
    // 不收的付法一律不够
    expect(canAfford(priced({ pricePoints: null }), 'POINTS', { points: 99999, balance: '0' })).toBe(false)
  })

  it('labels prices, funds, durations and validity', () => {
    expect(priceLabel(priced(), 'POINTS', t)).toBe('500 积分')
    expect(priceLabel(priced(), 'BALANCE', t)).toBe('¥6.00')
    expect(priceSummary(priced(), t)).toBe('500 积分 / ¥6.00')
    expect(fundsLabel({ points: 300, balance: '10' }, 'BALANCE', t)).toBe('余额 ¥10.00')
    expect(durationLabel(null, t)).toBe('永久')
    expect(durationLabel(30, t)).toBe('30 天')
    expect(expiryLabel(null, true, 'zh-CN', t)).toBe('永久有效')
    expect(expiryLabel('2026-11-04T08:00:00Z', false, 'zh-CN', t)).toBe('已于 2026/11/04 过期')
  })
})
