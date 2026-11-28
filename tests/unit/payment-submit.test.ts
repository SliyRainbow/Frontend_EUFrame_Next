import { submitPaymentForm } from '../../app/features/commerce/api/payment-submit'
import { paymentForm } from '../fixtures/payment-form'

describe('provider payment form submission', () => {
  afterEach(() => vi.restoreAllMocks())

  it('submits a UTF-8 POST with every signed value unchanged and removes the transient form', () => {
    const payment = paymentForm({ submit: 'field-name-cannot-shadow-the-native-method' })
    const captured: { form?: HTMLFormElement } = {}
    const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(function (this: HTMLFormElement) { captured.form = this })
    submitPaymentForm(payment)
    const sent = captured.form
    expect(submit).toHaveBeenCalledOnce()
    expect(sent?.method.toLowerCase()).toBe('post')
    expect(sent?.action).toBe(payment.action)
    expect(sent?.acceptCharset).toBe('UTF-8')
    expect(sent?.enctype).toBe('application/x-www-form-urlencoded')
    expect(Object.fromEntries(new FormData(sent))).toEqual(payment.fields)
    expect(document.querySelector('form')).toBeNull()
    expect(sent?.querySelectorAll('script')).toHaveLength(0)
  })

  it.each(['javascript:alert(1)', 'https://user:pass@pay.example.test/api/pay/submit', 'https://pay.example.test/?sign=foo', 'http://remote.example.test/'])(
    'rejects unsafe destinations before adding or submitting a form: %s', (action) => {
      const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {})
      expect(() => submitPaymentForm({ ...paymentForm(), action })).toThrow('Invalid payment destination')
      expect(submit).not.toHaveBeenCalled()
      expect(document.querySelector('form')).toBeNull()
    }
  )
})
