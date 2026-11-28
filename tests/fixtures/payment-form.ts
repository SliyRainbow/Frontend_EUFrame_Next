import type { PaymentForm } from '../../app/features/commerce/model/payment-form'

export function paymentForm(fields: Record<string, string> = {}): PaymentForm {
  return { action: 'https://pay.example.test/api/pay/submit', method: 'POST', fields: {
    pid: '1000', type: 'alipay', out_trade_no: 'TEST-PAYMENT', money: '0.01',
    name: '账户充值 & A+B', return_url: 'https://site.example/account/wallet?payNo=TEST-PAYMENT&source=checkout',
    sign: 'fixture+RSA/value==', sign_type: 'RSA', timestamp: '1795795713', ...fields
  } }
}
