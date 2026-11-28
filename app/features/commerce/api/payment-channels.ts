import { buildOptions, getDefaultFetcher, unwrap } from '../../../services/http'
import type { OrderRequestOptions } from './order'

export type OnlinePaymentChannel = 'ALIPAY' | 'WECHAT'

/** Only enabled identifiers are public to the buyer; gateway credentials remain on the server. */
export function fetchPaymentChannels(options: OrderRequestOptions = {}): Promise<OnlinePaymentChannel[]> {
  return unwrap(() => (options.fetcher ?? getDefaultFetcher())<OnlinePaymentChannel[]>(
    '/api/v1/commerce/payments/channels', buildOptions(options)
  ), 'api.commerce.paymentChannels')
}
