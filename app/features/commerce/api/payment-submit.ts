import type { PaymentForm } from '../model/payment-form'

/** Native form navigation encodes every field once, including RSA base64, Unicode and nested URLs. */
export function submitPaymentForm(payment: PaymentForm): void {
  const target = new URL(payment.action)
  const localHttp = target.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname)
  if (payment.method !== 'POST' || (target.protocol !== 'https:' && !localHttp)
    || target.username || target.password || target.search || target.hash) {
    throw new Error('Invalid payment destination')
  }
  const form = document.createElement('form')
  form.method = 'POST'
  form.action = payment.action
  form.acceptCharset = 'UTF-8'
  form.enctype = 'application/x-www-form-urlencoded'
  form.hidden = true
  for (const [name, value] of Object.entries(payment.fields)) {
    if (typeof value !== 'string') throw new Error('Invalid payment field')
    const input = document.createElement('input')
    input.type = 'hidden'
    input.name = name
    input.value = value
    form.append(input)
  }
  document.body.append(form)
  try {
    HTMLFormElement.prototype.submit.call(form)
  } finally {
    form.remove()
  }
}
