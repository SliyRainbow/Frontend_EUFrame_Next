import { fetchAccountOrders } from '../../app/features/commerce/api/accountOrders'
import { fetchWalletHistory } from '../../app/features/user/api/wallet'
import type { Fetcher } from '../../app/services/http'

it('preserves server order, namespace identity and exact pass payment amounts', async () => {
  const fetcher = vi.fn().mockResolvedValue({ data: { content: [{ id: 'CONTENT_PASS:9007199254740993', kind: 'CONTENT_PASS', pass: {
    id: '9007199254740993', purchaseNo: 'P1', name: '高级通行证', durationDays: 30, paymentMethod: 'BALANCE', paidPoints: null,
    paidAmount: '9007199254740993.01', expiresAt: null, expiryKnown: false, createdAt: '2026-11-09T00:00:00Z'
  } }], number: 1, size: 20, totalElements: 21, totalPages: 2 } }) as unknown as Fetcher
  const result = await fetchAccountOrders({ page: 2, size: 20, status: 'FULFILLED' }, { fetcher })
  expect(fetcher).toHaveBeenCalledWith('/api/v1/me/orders', expect.objectContaining({ query: { page: 2, size: 20, status: 'FULFILLED' } }))
  expect(result.content[0]).toMatchObject({ id: 'CONTENT_PASS:9007199254740993', kind: 'CONTENT_PASS', pass: { id: '9007199254740993', paidAmount: '9007199254740993.01' } })
  expect(result.totalElements).toBe(21)
})

it('keeps pending recharge amounts distinct from settled balance changes', async () => {
  const fetcher = vi.fn().mockResolvedValue({ data: { content: [
    { id: 'RECHARGE:1', userId: '7', type: 'BALANCE', amount: null, description: null, createTime: '', recharge: { payNo: 'R1', status: 'CREATED', amount: '99.00', channel: 'EPAY' } },
    { id: 'ENTRY:1', userId: '7', type: 'BALANCE', amount: '99.00', description: '到账', createTime: '', recharge: { payNo: 'R2', status: 'PAID', amount: '99.00', channel: 'EPAY' } }
  ], totalElements: 2, totalPages: 1 } }) as unknown as Fetcher
  const result = await fetchWalletHistory({ page: 1, size: 20, type: 'BALANCE' }, { fetcher })
  expect(fetcher).toHaveBeenCalledWith('/api/v1/me/wallet/records', expect.objectContaining({ query: { page: 1, size: 20, type: 'BALANCE' } }))
  expect(result.content.map(row => row.id)).toEqual(['RECHARGE:1', 'ENTRY:1'])
  expect(result.content[0]?.amount).toBeNull()
  expect(result.content[1]?.amount).toBe('99.00')
})

it('keeps redemption evidence and unknown expiry in the unified order page', async () => {
  const fetcher = vi.fn().mockResolvedValue({ data: {
    content: [{ id: 'CONTENT_PASS:45', kind: 'CONTENT_PASS', pass: {
      id: 45, purchaseNo: 'redeemed', name: 'Pass', durationDays: null, paymentMethod: 'REDEMPTION',
      paidPoints: null, paidAmount: null, expiresAt: null, expiryKnown: false, createdAt: '2025-01-01T00:00:00Z'
    } }], totalElements: 1, totalPages: 1, number: 0, size: 20
  } }) as unknown as Fetcher
  const result = await fetchAccountOrders({ page: 1, size: 20 }, { fetcher })
  expect(result.content[0]).toMatchObject({ kind: 'CONTENT_PASS', pass: {
    id: '45', paidAmount: null, paymentMethod: 'REDEMPTION', expiryKnown: false
  } })
})

it('preserves refunded recharge status within a single balance record', async () => {
  const fetcher = vi.fn().mockResolvedValue({ data: {
    content: [{ id: 'ENTRY:8', userId: 7, type: 'BALANCE', amount: '12.34', description: 'Top-up',
      createTime: '2025-01-01T00:00:00Z', recharge: { payNo: 'refunded', status: 'REFUNDED', amount: '12.34', channel: 'WECHAT' } }],
    totalElements: 1, totalPages: 1, number: 0, size: 20
  } }) as unknown as Fetcher
  const result = await fetchWalletHistory({ page: 1, size: 20, type: 'BALANCE' }, { fetcher })
  expect(result.content).toHaveLength(1)
  expect(result.content[0]).toMatchObject({ id: 'ENTRY:8', userId: '7', amount: '12.34', recharge: { status: 'REFUNDED' } })
})

it('forwards trimmed keyword up to 80 chars and omits blank keywords on /api/v1/me/orders', async () => {
  const fetcher = vi.fn().mockResolvedValue({ data: { content: [], number: 0, size: 20, totalElements: 0, totalPages: 0 } }) as unknown as Fetcher

  await fetchAccountOrders({ page: 1, size: 20, status: 'PAID', keyword: '  亚克力立牌  ' }, { fetcher })
  expect(fetcher).toHaveBeenNthCalledWith(1, '/api/v1/me/orders', expect.objectContaining({
    query: { page: 1, size: 20, status: 'PAID', keyword: '亚克力立牌' }
  }))

  await fetchAccountOrders({ page: 1, size: 20, keyword: '   ' }, { fetcher })
  expect(fetcher).toHaveBeenNthCalledWith(2, '/api/v1/me/orders', expect.objectContaining({
    query: { page: 1, size: 20 }
  }))

  const longKeyword = 'k'.repeat(95)
  await fetchAccountOrders({ page: 1, size: 20, keyword: longKeyword }, { fetcher })
  expect(fetcher).toHaveBeenNthCalledWith(3, '/api/v1/me/orders', expect.objectContaining({
    query: { page: 1, size: 20, keyword: 'k'.repeat(80) }
  }))
})
