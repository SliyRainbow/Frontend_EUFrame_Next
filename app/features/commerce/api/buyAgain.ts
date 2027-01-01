import { ApiError } from '../../../services/http'
import type { OrderLine } from '../model/order'
import { addCartItem, type CartRequestOptions } from './cart'

export interface BuyAgainResult {
  addedCount: number
  skippedCount: number
  totalCount: number
}

export interface BuyAgainOrderLinesOptions extends CartRequestOptions {
  /** 最大并发加购数，默认 4，最小为 1。 */
  concurrency?: number
}

const DEFAULT_BUY_AGAIN_CONCURRENCY = 4

function resolveConcurrency(value?: number): number {
  if (value === undefined || !Number.isFinite(value)) {
    return DEFAULT_BUY_AGAIN_CONCURRENCY
  }
  return Math.max(1, Math.floor(value))
}

/**
 * 再次购买：使用有界并发池将商城订单中的有效规格加入购物车。
 *
 * <p>单条 SKU 失效（404 / 已下架 / 商户限制等）时仅记为跳过，不中断其余有效商品加购；
 * 已被调用方主动取消（signal.aborted）时立即中止并向上抛出。</p>
 */
export async function buyAgainOrderLines(
  lines: readonly OrderLine[],
  options: BuyAgainOrderLinesOptions = {}
): Promise<BuyAgainResult> {
  if (options.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError')
  }

  const { concurrency: rawConcurrency, ...cartOptions } = options
  const concurrency = resolveConcurrency(rawConcurrency)

  const statuses: Array<'added' | 'skipped'> = Array.from({ length: lines.length }, () => 'skipped')
  const validTasks: Array<{ index: number, skuId: string, quantity: number }> = []
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (line && line.skuId && line.quantity > 0) {
      validTasks.push({ index, skuId: line.skuId, quantity: line.quantity })
    }
  }

  let cursor = 0
  let hasAbortError = false
  let abortError: unknown = null

  async function worker(): Promise<void> {
    while (cursor < validTasks.length) {
      if (options.signal?.aborted) {
        if (!hasAbortError) {
          hasAbortError = true
          abortError = new DOMException('Aborted', 'AbortError')
        }
        return
      }
      const task = validTasks[cursor]
      cursor += 1
      if (!task) return
      try {
        await addCartItem({ skuId: task.skuId, quantity: task.quantity }, cartOptions)
        statuses[task.index] = 'added'
      } catch (error) {
        if (options.signal?.aborted) {
          if (!hasAbortError) {
            hasAbortError = true
            abortError = error
          }
          return
        }
        if (error instanceof ApiError) error.silent = true
        statuses[task.index] = 'skipped'
      }
    }
  }

  const workerCount = Math.min(concurrency, validTasks.length)
  if (workerCount > 0) {
    await Promise.all(Array.from({ length: workerCount }, () => worker()))
  }

  if (hasAbortError) {
    throw abortError
  }
  if (options.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError')
  }

  let addedCount = 0
  let skippedCount = 0
  for (const status of statuses) {
    if (status === 'added') {
      addedCount += 1
    } else {
      skippedCount += 1
    }
  }

  return {
    addedCount,
    skippedCount,
    totalCount: lines.length
  }
}
