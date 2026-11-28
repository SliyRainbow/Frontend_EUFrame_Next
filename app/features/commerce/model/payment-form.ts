/** A backend-signed form for the payment provider. Values must remain unchanged until form encoding. */
export interface PaymentForm {
  action: string
  method: 'POST'
  fields: Record<string, string>
}
