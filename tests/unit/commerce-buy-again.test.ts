import { buyAgainOrderLines } from '../../app/features/commerce/api/buyAgain'
import type { OrderLine } from '../../app/features/commerce/model/order'
import { ApiError, type Fetcher } from '../../app/services/http'
import { apiProblem } from '../fixtures/api-problem'

function makeLine(overrides: Partial<OrderLine> = {}): OrderLine {
  return {
    id: '1001',
    productId: '31',
    skuId: '21',
    productTitle: '亚克力立牌',
    skuName: '标准款',
    unitPriceAmount: '35.00',
    unitPricePoints: null,
    quantity: 2,
    lineTotalAmount: '70.00',
    lineTotalPoints: 0,
    ...overrides
  }
}

function cartItemResponse(skuId: string, quantity: number) {
  return {
    data: {
      itemId: `cart-${skuId}`,
      skuId,
      productId: '31',
      merchantId: '41',
      merchantName: '夜流的小铺',
      productTitle: '亚克力立牌',
      skuName: '标准款',
      imageUrl: null,
      priceAmount: '35.00',
      pricePoints: null,
      quantity,
      available: true
    }
  }
}

describe('buyAgainOrderLines', () => {
  it('adds every valid SKU line to the cart sequentially', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(cartItemResponse('21', 2))
      .mockResolvedValueOnce(cartItemResponse('22', 1)) as unknown as Fetcher

    const result = await buyAgainOrderLines([
      makeLine({ id: '1', skuId: '21', quantity: 2 }),
      makeLine({ id: '2', skuId: '22', quantity: 1 })
    ], { fetcher })

    expect(result).toEqual({ addedCount: 2, skippedCount: 0, totalCount: 2 })
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(fetcher).toHaveBeenNthCalledWith(1, '/api/v1/commerce/cart/items', expect.objectContaining({
      method: 'POST',
      body: { skuId: '21', quantity: 2 }
    }))
    expect(fetcher).toHaveBeenNthCalledWith(2, '/api/v1/commerce/cart/items', expect.objectContaining({
      method: 'POST',
      body: { skuId: '22', quantity: 1 }
    }))
  })

  it('skips lines with null skuId and continues past 404 or merchant restriction errors without aborting valid SKUs', async () => {
    const notFound = new ApiError(404, 'SKU not found', 'commerce.sku.not_found', apiProblem(404, 'commerce.sku.not_found', 'SKU not found'))
    const merchantBlocked = new ApiError(409, 'Merchant closed', 'commerce.merchant.closed', apiProblem(409, 'commerce.merchant.closed', 'Merchant closed'))
    const fetcher = vi.fn()
      .mockRejectedValueOnce(notFound)
      .mockResolvedValueOnce(cartItemResponse('23', 3))
      .mockRejectedValueOnce(merchantBlocked) as unknown as Fetcher

    const result = await buyAgainOrderLines([
      makeLine({ id: '1', skuId: null, quantity: 1 }),
      makeLine({ id: '2', skuId: '21', quantity: 1 }),
      makeLine({ id: '3', skuId: '23', quantity: 3 }),
      makeLine({ id: '4', skuId: '24', quantity: 1 })
    ], { fetcher })

    expect(result).toEqual({ addedCount: 1, skippedCount: 3, totalCount: 4 })
    expect(fetcher).toHaveBeenCalledTimes(3)
    expect(notFound.silent).toBe(true)
    expect(merchantBlocked.silent).toBe(true)
  })

  it('returns zero added when every line is unavailable or missing skuId', async () => {
    const fetcher = vi.fn() as unknown as Fetcher
    const result = await buyAgainOrderLines([makeLine({ skuId: null })], { fetcher })
    expect(result).toEqual({ addedCount: 0, skippedCount: 1, totalCount: 1 })
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('stops immediately when the abort signal is triggered', async () => {
    const controller = new AbortController()
    const fetcher = vi.fn().mockImplementationOnce(async () => {
      controller.abort()
      throw new DOMException('Aborted', 'AbortError')
    }) as unknown as Fetcher

    await expect(buyAgainOrderLines([
      makeLine({ id: '1', skuId: '21' }),
      makeLine({ id: '2', skuId: '22' })
    ], { fetcher, signal: controller.signal })).rejects.toThrow()
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})
