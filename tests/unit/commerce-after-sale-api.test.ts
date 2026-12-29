import { apiProblem } from '../fixtures/api-problem'
/**
 * 售后接口的传输契约（买家 + 店主 + 退货地址）。
 *
 * 钉住：方法、路径与请求体；线上 number 形态的 id 与金额被字符串化；不筛选时不带 status；
 * 退货地址还没设时是 null 而不是报错；以及页面认错误用的几个判定只认对应的 409。
 */
import {
  escalateAfterSale,
  fetchMyAfterSale,
  fetchMyAfterSales,
  fetchOrderAfterSales,
  isAfterSaleConflict,
  requestAfterSale,
  shipAfterSaleReturn,
  withdrawAfterSale
} from '../../app/features/commerce/api/afterSale'
import {
  approveAfterSale,
  fetchMerchantAfterSale,
  fetchMerchantAfterSales,
  fetchMerchantOrderAfterSales,
  fetchReturnAddress,
  isReturnAddressMissingError,
  receiveAfterSaleReturn,
  rejectAfterSale,
  saveReturnAddress
} from '../../app/features/commerce/api/merchantAfterSale'
import { isAfterSalePendingError } from '../../app/features/commerce/api/merchantOrder'
import { ApiError, type Fetcher } from '../../app/services/http'

/** 线上形状：id 与金额刻意写成 number，验证映射层会字符串化。 */
function afterSaleWire(overrides: Record<string, unknown> = {}) {
  return {
    id: 5,
    orderId: 9,
    orderNo: '202610010001',
    buyerUserId: 21,
    merchantId: 11,
    merchantName: '周边小铺',
    type: 'REFUND_ONLY',
    status: 'REQUESTED',
    reason: '拍错了',
    resolutionNote: null,
    dueAt: '2026-10-03T08:00:00Z',
    returnReceiverName: null,
    returnReceiverPhone: null,
    returnReceiverAddress: null,
    returnCarrier: null,
    returnTrackingNo: null,
    returnShippedAt: null,
    paymentMethod: 'BALANCE',
    refundAmount: 79.8,
    refundPoints: 0,
    createdAt: '2026-10-01T08:00:00Z',
    closedAt: null,
    ...overrides
  }
}

function detailWire() {
  return {
    afterSale: afterSaleWire({ status: 'REFUNDED' }),
    timeline: [{ from: null, to: 'REQUESTED', actor: 'BUYER', actorId: 21, note: null, createdAt: '2026-10-01T08:00:00Z' }],
    refunds: [{
      id: 3, refundNo: 'RF1', orderId: 9, orderNo: '202610010001', afterSaleId: 5, payNo: null, channelTradeNo: null,
      method: 'BALANCE', amount: 79.8, points: null, status: 'SUCCEEDED', failureReason: null,
      createdAt: '2026-10-01T08:00:00Z', finishedAt: '2026-10-01T08:00:01Z'
    }]
  }
}

function recordingFetcher<T>(data: T) {
  const calls: Array<{ url: string; options: Record<string, unknown> }> = []
  const fetcher = vi.fn(async (url: string, options: Record<string, unknown>) => {
    calls.push({ url, options })
    return { data }
  }) as unknown as Fetcher
  return { calls, fetcher }
}

function page(content: unknown[]) {
  return { content, totalElements: content.length, totalPages: 1, number: 0, size: 20 }
}

function conflict(messageKey: string): ApiError {
  return new ApiError(409, '冲突', messageKey, apiProblem(409, messageKey, '冲突'))
}

describe('buyer after-sale api', () => {
  it('fetchMyAfterSales pages through my requests and stringifies ids and amounts', async () => {
    const { calls, fetcher } = recordingFetcher(page([afterSaleWire()]))

    const result = await fetchMyAfterSales({ page: 2, size: 20 }, { fetcher })

    expect(calls[0]?.url).toBe('/api/v1/commerce/claims')
    expect(calls[0]?.options.query).toEqual({ page: 2, size: 20 })
    const first = result.content[0]!
    expect(first.id).toBe('5')
    expect(first.orderId).toBe('9')
    expect(first.merchantId).toBe('11')
    expect(first.refundAmount).toBe('79.8')
  })

  it('fetchMyAfterSale returns the request with its timeline, evidences, and refunds', async () => {
    const wire = detailWire()
    wire.timeline[0] = {
      ...wire.timeline[0]!,
      evidences: [
        { assetId: 901, url: '/api/v1/media/901/content', mimeType: 'image/jpeg', byteSize: 4096, width: 800, height: 600 }
      ]
    } as typeof wire.timeline[0] & { evidences: unknown[] }
    const { calls, fetcher } = recordingFetcher(wire)

    const detail = await fetchMyAfterSale('5', { fetcher })

    expect(calls[0]?.url).toBe('/api/v1/commerce/claims/5')
    expect(detail.afterSale.status).toBe('REFUNDED')
    expect(detail.timeline[0]?.actorId).toBe('21')
    expect(detail.timeline[0]?.evidences).toEqual([
      { assetId: '901', url: '/api/v1/media/901/content', mimeType: 'image/jpeg', byteSize: 4096, width: 800, height: 600 }
    ])
    expect(detail.refunds[0]).toMatchObject({ id: '3', afterSaleId: '5', amount: '79.8' })
  })

  it('fetchOrderAfterSales reads one order\'s requests', async () => {
    const { calls, fetcher } = recordingFetcher([afterSaleWire(), afterSaleWire({ id: 4, status: 'WITHDRAWN' })])

    const list = await fetchOrderAfterSales('9', { fetcher })

    expect(calls[0]?.url).toBe('/api/v1/commerce/orders/9/claims')
    expect(list.map(item => item.id)).toEqual(['5', '4'])
  })

  it('requestAfterSale POSTs the order, the kind and the reason', async () => {
    const { calls, fetcher } = recordingFetcher(afterSaleWire())

    const created = await requestAfterSale({ orderId: '9007199254740993', type: 'RETURN_AND_REFUND', reason: '尺寸不对' }, { fetcher })

    expect(calls[0]).toMatchObject({
      url: '/api/v1/commerce/claims',
      // 订单 id 照字符串送：超过 2^53 的 Long 转成 number 会丢精度
      options: { method: 'POST', body: { orderId: '9007199254740993', type: 'RETURN_AND_REFUND', reason: '尺寸不对' } }
    })
    expect(created.id).toBe('5')
  })

  it('requestAfterSale includes evidenceAssetIds when provided', async () => {
    const { calls, fetcher } = recordingFetcher(afterSaleWire())

    await requestAfterSale({
      orderId: '9',
      type: 'RETURN_AND_REFUND',
      reason: '外盒破损',
      evidenceAssetIds: ['101', '102']
    }, { fetcher })

    expect(calls[0]).toMatchObject({
      url: '/api/v1/commerce/claims',
      options: {
        method: 'POST',
        body: { orderId: '9', type: 'RETURN_AND_REFUND', reason: '外盒破损', evidenceAssetIds: ['101', '102'] }
      }
    })
  })

  it('escalateAfterSale sends optional rebuttalNote and evidenceAssetIds and keeps empty body backward compatible', async () => {
    const withRebuttal = recordingFetcher(afterSaleWire({ status: 'ESCALATED' }))
    await escalateAfterSale('5', { rebuttalNote: '  开箱即破损  ', evidenceAssetIds: ['201', '202'] }, { fetcher: withRebuttal.fetcher })
    expect(withRebuttal.calls[0]).toMatchObject({
      url: '/api/v1/commerce/claims/5/escalate',
      options: { method: 'POST', body: { rebuttalNote: '开箱即破损', evidenceAssetIds: ['201', '202'] } }
    })

    const emptyInput = recordingFetcher(afterSaleWire({ status: 'ESCALATED' }))
    await escalateAfterSale('5', { rebuttalNote: '   ', evidenceAssetIds: [] }, { fetcher: emptyInput.fetcher })
    expect(emptyInput.calls[0]?.options.body).toBeUndefined()
  })

  it('withdraws, escalates and records the return shipment on their own paths', async () => {
    const withdraw = recordingFetcher(afterSaleWire({ status: 'WITHDRAWN' }))
    expect((await withdrawAfterSale('5', { fetcher: withdraw.fetcher })).status).toBe('WITHDRAWN')
    expect(withdraw.calls[0]).toMatchObject({ url: '/api/v1/commerce/claims/5/withdraw', options: { method: 'POST' } })

    const escalate = recordingFetcher(afterSaleWire({ status: 'ESCALATED' }))
    await escalateAfterSale('5', { fetcher: escalate.fetcher })
    expect(escalate.calls[0]).toMatchObject({ url: '/api/v1/commerce/claims/5/escalate', options: { method: 'POST' } })

    const ship = recordingFetcher(afterSaleWire({ status: 'RETURN_SHIPPED' }))
    await shipAfterSaleReturn('5', { carrier: '顺丰速运', trackingNo: 'SF123' }, { fetcher: ship.fetcher })
    expect(ship.calls[0]).toMatchObject({
      url: '/api/v1/commerce/claims/5/shipment',
      options: { method: 'POST', body: { carrier: '顺丰速运', trackingNo: 'SF123' } }
    })
  })

  it('treats any 409 as "the page is out of date"', () => {
    expect(isAfterSaleConflict(conflict('commerce.after_sale.already_open'))).toBe(true)
    expect(isAfterSaleConflict(conflict('commerce.after_sale.too_many'))).toBe(true)
    expect(isAfterSaleConflict(new ApiError(400, 'bad', "api.invalid_request"))).toBe(false)
    expect(isAfterSaleConflict(new Error('network'))).toBe(false)
  })
})

describe('merchant after-sale api', () => {
  it('fetchMerchantAfterSales filters on the server and leaves status out when showing all', async () => {
    const { calls, fetcher } = recordingFetcher(page([afterSaleWire()]))

    const result = await fetchMerchantAfterSales({ status: 'REQUESTED', page: 1, size: 1 }, { fetcher })
    await fetchMerchantAfterSales({ status: null, page: 1, size: 20 }, { fetcher })

    expect(calls[0]?.url).toBe('/api/v1/commerce/merchant/claims')
    expect(calls[0]?.options.query).toEqual({ status: 'REQUESTED', page: 1, size: 1 })
    // 空串会被后端当成非法状态：不筛选时整个参数不带
    expect((calls[1]?.options.query as Record<string, unknown>).status).toBeUndefined()
    expect(result.content[0]?.refundAmount).toBe('79.8')
  })

  it('reads one request and one order\'s requests', async () => {
    const detail = recordingFetcher(detailWire())
    expect((await fetchMerchantAfterSale('5', { fetcher: detail.fetcher })).refunds[0]?.id).toBe('3')
    expect(detail.calls[0]?.url).toBe('/api/v1/commerce/merchant/claims/5')

    const ofOrder = recordingFetcher([afterSaleWire()])
    expect((await fetchMerchantOrderAfterSales('9', { fetcher: ofOrder.fetcher }))[0]?.orderId).toBe('9')
    expect(ofOrder.calls[0]?.url).toBe('/api/v1/commerce/merchant/orders/9/claims')
  })

  it('approves without a body, declines with the reason, and confirms a return', async () => {
    const approve = recordingFetcher(afterSaleWire({ status: 'REFUNDING' }))
    await approveAfterSale('5', { fetcher: approve.fetcher })
    expect(approve.calls[0]?.url).toBe('/api/v1/commerce/merchant/claims/5/approve')
    expect(approve.calls[0]?.options.method).toBe('POST')
    expect(approve.calls[0]?.options.body).toBeUndefined()

    const reject = recordingFetcher(afterSaleWire({ status: 'REJECTED', resolutionNote: '已拆封' }))
    const rejected = await rejectAfterSale('5', '已拆封', { fetcher: reject.fetcher })
    expect(reject.calls[0]).toMatchObject({
      url: '/api/v1/commerce/merchant/claims/5/reject',
      options: { method: 'POST', body: { note: '已拆封' } }
    })
    expect(rejected.resolutionNote).toBe('已拆封')

    const rejectWithEvidence = recordingFetcher(afterSaleWire({ status: 'REJECTED', resolutionNote: '发货前完好' }))
    await rejectAfterSale('5', '发货前完好', ['301', '302'], { fetcher: rejectWithEvidence.fetcher })
    expect(rejectWithEvidence.calls[0]).toMatchObject({
      url: '/api/v1/commerce/merchant/claims/5/reject',
      options: { method: 'POST', body: { note: '发货前完好', evidenceAssetIds: ['301', '302'] } }
    })

    const receive = recordingFetcher(afterSaleWire({ status: 'REFUNDING' }))
    await receiveAfterSaleReturn('5', { fetcher: receive.fetcher })
    expect(receive.calls[0]).toMatchObject({ url: '/api/v1/commerce/merchant/claims/5/receipt', options: { method: 'POST' } })
  })

  it('reads a missing return address as null and saves the whole address with PUT', async () => {
    const missing = recordingFetcher(null)
    expect(await fetchReturnAddress({ fetcher: missing.fetcher })).toBeNull()
    expect(missing.calls[0]?.url).toBe('/api/v1/commerce/merchant/returns/address')

    const address = {
      receiverName: '夜流', receiverPhone: '13800000000', province: '浙江省', city: '杭州市',
      district: null, detail: '文三路 100 号', postalCode: null
    }
    const save = recordingFetcher(address)
    expect(await saveReturnAddress(address, { fetcher: save.fetcher })).toEqual(address)
    expect(save.calls[0]).toMatchObject({
      url: '/api/v1/commerce/merchant/returns/address',
      options: { method: 'PUT', body: address }
    })
  })

  it('recognises the two refusals the pages explain themselves, and nothing else', () => {
    expect(isReturnAddressMissingError(conflict('commerce.after_sale.return_address_missing'))).toBe(true)
    expect(isReturnAddressMissingError(conflict('commerce.after_sale.invalid_transition'))).toBe(false)
    expect(isAfterSalePendingError(conflict('commerce.order.after_sale_pending'))).toBe(true)
    expect(isAfterSalePendingError(conflict('commerce.order.invalid_transition'))).toBe(false)
    expect(isAfterSalePendingError(new Error('boom'))).toBe(false)
  })
})
