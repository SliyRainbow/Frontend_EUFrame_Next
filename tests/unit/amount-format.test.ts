import { formatMoneyAmount } from '../../app/utils/amount'

describe('money display', () => {
  it('preserves cents and large decimal strings without a floating-point conversion', () => {
    expect(formatMoneyAmount(0.1)).toBe('0.10')
    expect(formatMoneyAmount('0')).toBe('0.00')
    expect(formatMoneyAmount('00035.0000')).toBe('35.00')
    expect(formatMoneyAmount('99999999999999999.99')).toBe('99999999999999999.99')
    expect(formatMoneyAmount('-0.01')).toBe('-0.01')
  })

  it('does not silently round invalid monetary precision', () => {
    expect(formatMoneyAmount(null)).toBe('—')
    expect(formatMoneyAmount('0.001')).toBe('—')
    expect(formatMoneyAmount('unknown')).toBe('—')
  })
})
