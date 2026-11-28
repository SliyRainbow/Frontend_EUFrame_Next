import { rechargePayNoFromReturn } from '../../app/features/commerce/model/recharge-return'

describe('recharge return references', () => {
  it('accepts matching site and gateway references without trusting a paid flag', () => {
    const query = Object.fromEntries(new URLSearchParams('payNo=R123&out_trade_no=R123&trade_status=TRADE_SUCCESS'))
    expect(rechargePayNoFromReturn(query)).toBe('R123')
    expect(rechargePayNoFromReturn({ trade_status: 'TRADE_SUCCESS', money: '0.01' })).toBeNull()
  })

  it('rejects conflicting, repeated conflicting or non-recharge gateway references', () => {
    expect(rechargePayNoFromReturn({ payNo: 'R1', out_trade_no: 'R2' })).toBeNull()
    expect(rechargePayNoFromReturn({ payNo: ['R1', 'R2'] })).toBeNull()
    expect(rechargePayNoFromReturn({ out_trade_no: 'ORDER-123' })).toBeNull()
  })

  it('validates reference length and does not decode arbitrary parameter values', () => {
    expect(rechargePayNoFromReturn({ payNo: 'R' + '1'.repeat(40) })).toBeNull()
    expect(rechargePayNoFromReturn({ payNo: 'R1&payNo=R2' })).toBeNull()
    expect(rechargePayNoFromReturn({ payNo: '%52%31' })).toBeNull()
    expect(rechargePayNoFromReturn({ 'amp;payNo': 'R1' })).toBeNull()
    expect(rechargePayNoFromReturn({ payNo: ['R1', 'R1'] })).toBeNull()
  })
})
