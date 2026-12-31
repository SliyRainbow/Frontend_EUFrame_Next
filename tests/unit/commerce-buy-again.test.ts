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

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason?: unknown) => void
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function flushMicrotasks(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, 0))
}

describe('buyAgainOrderLines', () => {
  it('adds valid SKU lines concurrently up to the default concurrency cap of 4', async () => {
    const deferredBySku = new Map<string, Deferred<ReturnType<typeof cartItemResponse>>>()
    let inFlight = 0
    let maxInFlight = 0

    const fetcher = vi.fn((_path: string, opts?: { body?: { skuId: string, quantity: number } }) => {
      const skuId = opts?.body?.skuId ?? ''
      inFlight += 1
      maxInFlight = Math.max(maxInFlight, inFlight)
      const deferred = createDeferred<ReturnType<typeof cartItemResponse>>()
      deferredBySku.set(skuId, deferred)
      return deferred.promise.finally(() => {
        inFlight -= 1
      })
    })

    const lines = [
      makeLine({ id: '1', skuId: '21', quantity: 2 }),
      makeLine({ id: '2', skuId: '22', quantity: 1 }),
      makeLine({ id: '3', skuId: '23', quantity: 3 }),
      makeLine({ id: '4', skuId: '24', quantity: 1 }),
      makeLine({ id: '5', skuId: '25', quantity: 4 }),
      makeLine({ id: '6', skuId: '26', quantity: 2 })
    ]

    const pending = buyAgainOrderLines(lines, { fetcher: fetcher as unknown as Fetcher })
    await flushMicrotasks()

    // Must overlap up to default concurrency (4); serial execution would only have 1 in flight.
    expect(fetcher).toHaveBeenCalledTimes(4)
    expect(inFlight).toBe(4)
    expect(maxInFlight).toBe(4)

    deferredBySku.get('21')?.resolve(cartItemResponse('21', 2))
    deferredBySku.get('22')?.resolve(cartItemResponse('22', 1))
    await flushMicrotasks()

    expect(fetcher).toHaveBeenCalledTimes(6)
    expect(inFlight).toBe(4)
    expect(maxInFlight).toBe(4)

    deferredBySku.get('23')?.resolve(cartItemResponse('23', 3))
    deferredBySku.get('24')?.resolve(cartItemResponse('24', 1))
    deferredBySku.get('25')?.resolve(cartItemResponse('25', 4))
    deferredBySku.get('26')?.resolve(cartItemResponse('26', 2))

    const result = await pending

    expect(result).toEqual({ addedCount: 6, skippedCount: 0, totalCount: 6 })
    expect(fetcher).toHaveBeenCalledTimes(6)
    expect(fetcher).toHaveBeenNthCalledWith(1, '/api/v1/commerce/cart/items', expect.objectContaining({
      method: 'POST',
      body: { skuId: '21', quantity: 2 }
    }))
    expect(fetcher).toHaveBeenNthCalledWith(6, '/api/v1/commerce/cart/items', expect.objectContaining({
      method: 'POST',
      body: { skuId: '26', quantity: 2 }
    }))
  })

  it('respects custom concurrency and clamps non-positive values to 1', async () => {
    let inFlight = 0
    let maxInFlight = 0
    const deferreds: Array<Deferred<ReturnType<typeof cartItemResponse>>> = []

    const fetcher = vi.fn((_path: string, _opts?: { body?: { skuId: string, quantity: number } }) => {
      inFlight += 1
      maxInFlight = Math.max(maxInFlight, inFlight)
      const deferred = createDeferred<ReturnType<typeof cartItemResponse>>()
      deferreds.push(deferred)
      return deferred.promise.finally(() => {
        inFlight -= 1
      })
    })

    const pending = buyAgainOrderLines([
      makeLine({ id: '1', skuId: '31', quantity: 1 }),
      makeLine({ id: '2', skuId: '32', quantity: 1 }),
      makeLine({ id: '3', skuId: '33', quantity: 1 })
    ], { fetcher: fetcher as unknown as Fetcher, concurrency: 0 })

    await flushMicrotasks()
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(maxInFlight).toBe(1)

    deferreds[0]?.resolve(cartItemResponse('31', 1))
    await flushMicrotasks()
    expect(fetcher).toHaveBeenCalledTimes(2)

    deferreds[1]?.resolve(cartItemResponse('32', 1))
    await flushMicrotasks()
    expect(fetcher).toHaveBeenCalledTimes(3)

    deferreds[2]?.resolve(cartItemResponse('33', 1))
    const result = await pending
    expect(result).toEqual({ addedCount: 3, skippedCount: 0, totalCount: 3 })
    expect(maxInFlight).toBe(1)
  })

  it('skips lines with null skuId or non-positive quantity and continues past 404 or merchant restriction errors', async () => {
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
      makeLine({ id: '4', skuId: '24', quantity: 1 }),
      makeLine({ id: '5', skuId: '25', quantity: 0 })
    ], { fetcher })

    expect(result).toEqual({ addedCount: 1, skippedCount: 4, totalCount: 5 })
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

  it('throws AbortError immediately when the signal is already aborted', async () => {
    const controller = new AbortController()
    controller.abort()
    const fetcher = vi.fn() as unknown as Fetcher

    await expect(buyAgainOrderLines([
      makeLine({ id: '1', skuId: '21' })
    ], { fetcher, signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' })
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('prevents queued lines from starting and cleanly propagates abort across active workers', async () => {
    const controller = new AbortController()
    const abortError = new DOMException('Aborted', 'AbortError')
    const deferreds: Array<Deferred<ReturnType<typeof cartItemResponse>>> = []

    const fetcher = vi.fn((_path: string, opts?: { signal?: AbortSignal }) => {
      const deferred = createDeferred<ReturnType<typeof cartItemResponse>>()
      deferreds.push(deferred)
      opts?.signal?.addEventListener('abort', () => {
        deferred.reject(abortError)
      }, { once: true })
      return deferred.promise
    })

    const pending = buyAgainOrderLines([
      makeLine({ id: '1', skuId: '21' }),
      makeLine({ id: '2', skuId: '22' }),
      makeLine({ id: '3', skuId: '23' }),
      makeLine({ id: '4', skuId: '24' })
    ], { fetcher: fetcher as unknown as Fetcher, signal: controller.signal, concurrency: 2 })

    await flushMicrotasks()
    expect(fetcher).toHaveBeenCalledTimes(2)

    controller.abort()

    await expect(pending).rejects.toThrow('Aborted')
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
})
