/**
 * 商户工作台与收货地址簿的传输契约。
 *
 * 除了方法/路径/请求体，重点钉住 id 的字符串化：后端 Long 以 JSON number 下来，
 * 进模型前必须过 normalizeId——精度坑不能留到页面里才炸（结算页曾因此
 * 把「立即购买」变成「没有可结算的商品」）。
 */
import { fetchMyShop, updateShopProfile } from '../../app/features/commerce/api/merchant-workspace'
import {
  createAddress,
  deleteAddress,
  fetchMyAddresses,
  markAddressDefault,
  updateAddress
} from '../../app/features/commerce/api/shipping-address'
import type { Fetcher } from '../../app/services/http'

/** 线上形状：merchantId 刻意写成 number，验证映射层会字符串化。 */
function workspaceWire(overrides: Record<string, unknown> = {}) {
  return {
    merchantId: 11,
    displayName: '夜流的小铺',
    summary: null,
    logoUrl: null,
    avatarUrl: null,
    status: 'ACTIVE',
    tierCode: 'STANDARD',
    active: true,
    ...overrides
  }
}

function addressWire(overrides: Record<string, unknown> = {}) {
  return {
    id: 501,
    receiverName: '阿绫',
    receiverPhone: '13800000000',
    province: '浙江省',
    city: '杭州市',
    district: '西湖区',
    detail: '文三路 100 号',
    postalCode: '310012',
    defaultAddress: true,
    ...overrides
  }
}

function recordingFetcher<T>(data: T) {
  const calls: Array<{ url: string; options: unknown }> = []
  const fetcher = vi.fn(async (url: string, options: unknown) => {
    calls.push({ url, options })
    return data === undefined ? undefined : { data }
  }) as unknown as Fetcher
  return { calls, fetcher }
}

describe('merchant workspace api', () => {
  it('fetchMyShop GETs my shop and stringifies the merchant id', async () => {
    const { calls, fetcher } = recordingFetcher(workspaceWire())

    const workspace = await fetchMyShop({ fetcher })

    expect(calls[0]?.url).toBe('/api/v1/commerce/merchant/shop')
    expect(workspace?.merchantId).toBe('11')
    expect(workspace?.active).toBe(true)
  })

  it('keeps "can trade" and "can fulfil orders" apart: a suspended shop still ships', async () => {
    const { fetcher } = recordingFetcher(workspaceWire({ status: 'SUSPENDED', active: false, canFulfilOrders: true }))

    const workspace = await fetchMyShop({ fetcher })

    expect(workspace?.active).toBe(false)
    expect(workspace?.canFulfilOrders).toBe(true)
  })

  it('falls back to "active" when an older backend does not send canFulfilOrders yet', async () => {
    // 前后端不是原子上线的：旧后端正是按 active 拒绝发货的，退回它，行为与升级前一致
    const suspended = recordingFetcher(workspaceWire({ status: 'SUSPENDED', active: false }))
    expect((await fetchMyShop({ fetcher: suspended.fetcher }))?.canFulfilOrders).toBe(false)

    const active = recordingFetcher(workspaceWire())
    expect((await fetchMyShop({ fetcher: active.fetcher }))?.canFulfilOrders).toBe(true)
  })

  it('fetchMyShop returns null for someone who is not a merchant', async () => {
    // 「还不是商户」是正常状态，后端给 data: null 而不是 403——
    // 前端据此把人导去入驻页，而不是当错误处理
    const { fetcher } = recordingFetcher(null)

    expect(await fetchMyShop({ fetcher })).toBeNull()
  })

  it('updateShopProfile PUTs the profile', async () => {
    const { calls, fetcher } = recordingFetcher(workspaceWire({ displayName: '改过的名字' }))

    const updated = await updateShopProfile(
      { displayName: '改过的名字', summary: null, logoUrl: null }, { fetcher })

    expect(calls[0]).toMatchObject({
      url: '/api/v1/commerce/merchant/shop',
      options: { method: 'PUT', body: { displayName: '改过的名字', summary: null, logoUrl: null } }
    })
    expect(updated.displayName).toBe('改过的名字')
  })
})

describe('shipping address api', () => {
  it('fetchMyAddresses GETs the address book and stringifies ids', async () => {
    const { calls, fetcher } = recordingFetcher([addressWire(), addressWire({ id: 502 })])

    const addresses = await fetchMyAddresses({ fetcher })

    expect(calls[0]?.url).toBe('/api/v1/commerce/addresses')
    expect(addresses.map(address => address.id)).toEqual(['501', '502'])
  })

  it('createAddress POSTs the form', async () => {
    const { calls, fetcher } = recordingFetcher(addressWire())

    await createAddress({
      receiverName: '阿绫',
      receiverPhone: '13800000000',
      province: '浙江省',
      city: '杭州市',
      district: null,
      detail: '文三路 100 号',
      postalCode: null,
      makeDefault: true
    }, { fetcher })

    expect(calls[0]).toMatchObject({
      url: '/api/v1/commerce/addresses',
      options: { method: 'POST', body: { receiverName: '阿绫', makeDefault: true } }
    })
  })

  it('updateAddress PUTs to the address path', async () => {
    const { calls, fetcher } = recordingFetcher(addressWire())

    await updateAddress('501', {
      receiverName: '赫星',
      receiverPhone: '13900000000',
      province: '北京市',
      city: '北京市',
      district: null,
      detail: '建国路 1 号',
      postalCode: null,
      makeDefault: false
    }, { fetcher })

    expect(calls[0]?.url).toBe('/api/v1/commerce/addresses/501')
    expect((calls[0]?.options as { method: string }).method).toBe('PUT')
  })

  it('markAddressDefault and deleteAddress hit their own verbs', async () => {
    const markCall = recordingFetcher(addressWire())
    await markAddressDefault('501', { fetcher: markCall.fetcher })
    expect(markCall.calls[0]?.url).toBe('/api/v1/commerce/addresses/501/default')
    expect((markCall.calls[0]?.options as { method: string }).method).toBe('POST')

    const deleteCall = recordingFetcher(undefined)
    await deleteAddress('501', { fetcher: deleteCall.fetcher })
    expect(deleteCall.calls[0]?.url).toBe('/api/v1/commerce/addresses/501')
    expect((deleteCall.calls[0]?.options as { method: string }).method).toBe('DELETE')
  })
})
