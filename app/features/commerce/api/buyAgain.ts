import { ApiError } from '../../../services/http'
import type { OrderLine } from '../model/order'
import { addCartItem, type CartRequestOptions } from './cart'

export interface BuyAgainResult {
  addedCount: number
  skippedCount: number
  totalCount: number
}

/**
 * 再次购买：逐行将商城订单中的有效规格加入购物车。
 *
 * <p>单条 SKU 失效（404 / 已下架 / 商户限制等）时仅记为跳过，不中断其余有效商品加购；
 * 已被调用方主动取消（signal.aborted）时立即中止并向上抛出。</p>
 */
export async function buyAgainOrderLines(
  lines: readonly OrderLine[],
  options: CartRequestOptions = {}
): Promise<BuyAgainResult> {
  let addedCount = 0
  let skippedCount = 0

  for (const line of lines) {
    if (options.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError')
    }
    if (!line.skuId || line.quantity <= 0) {
      skippedCount += 1
      continue
    }
    try {
      await addCartItem({ skuId: line.skuId, quantity: line.quantity }, options)
      addedCount += 1
    } catch (error) {
      if (options.signal?.aborted) throw error
      if (error instanceof ApiError) error.silent = true
      skippedCount += 1
    }
  }

  return {
    addedCount,
    skippedCount,
    totalCount: lines.length
  }
}
