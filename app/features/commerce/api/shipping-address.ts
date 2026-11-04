import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import type { ShippingAddress, ShippingAddressInput } from '../model/shipping-address'

/**
 * 收货地址簿接口。
 *
 * <p>归属由登录身份决定，路径上没有 userId。地址簿是十几条量级，列表不分页。</p>
 */
export interface ShippingAddressRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

const BASE_PATH = '/api/commerce/addresses'

/** 线上 id 可能是 JSON number，进模型前统一字符串化（与店面接口同一处理）。 */
type ShippingAddressWire = Omit<ShippingAddress, 'id'> & { id: ApiId }

function mapAddress(wire: ShippingAddressWire): ShippingAddress {
  return { ...wire, id: normalizeId(wire.id, 'shipping address id') }
}

/** 我的全部地址：默认地址在前。 */
export async function fetchMyAddresses(
  options: ShippingAddressRequestOptions = {}
): Promise<ShippingAddress[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const addresses = await unwrap(
    () => fetcher<ShippingAddressWire[]>(BASE_PATH,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchMyAddresses'
  )
  return addresses.map(mapAddress)
}

export async function createAddress(
  input: ShippingAddressInput,
  options: ShippingAddressRequestOptions = {}
): Promise<ShippingAddress> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return mapAddress(await unwrap(
    () => fetcher<ShippingAddressWire>(BASE_PATH,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: input, signal: options.signal })),
    'api.commerce.createAddress'
  ))
}

export async function updateAddress(
  addressId: string,
  input: ShippingAddressInput,
  options: ShippingAddressRequestOptions = {}
): Promise<ShippingAddress> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return mapAddress(await unwrap(
    () => fetcher<ShippingAddressWire>(`${BASE_PATH}/${encodeURIComponent(addressId)}`,
      buildOptions({ apiBase: options.apiBase, method: 'PUT', body: input, signal: options.signal })),
    'api.commerce.updateAddress'
  ))
}

export async function markAddressDefault(
  addressId: string,
  options: ShippingAddressRequestOptions = {}
): Promise<ShippingAddress> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return mapAddress(await unwrap(
    () => fetcher<ShippingAddressWire>(`${BASE_PATH}/${encodeURIComponent(addressId)}/default`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })),
    'api.commerce.markAddressDefault'
  ))
}

export async function deleteAddress(
  addressId: string,
  options: ShippingAddressRequestOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<void>(`${BASE_PATH}/${encodeURIComponent(addressId)}`,
      buildOptions({ apiBase: options.apiBase, method: 'DELETE', signal: options.signal })),
    'api.commerce.deleteAddress'
  )
}
