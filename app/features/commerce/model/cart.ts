/**
 * 购物车的买家视图模型。
 *
 * <p>id 一律是字符串：后端是 Long/BIGINT，可能超出 `Number.MAX_SAFE_INTEGER`，
 * 全站统一以十进制字符串传输，前端只当不透明标识比较相等性。</p>
 *
 * <p>金额是 BigDecimal 序列化出的字符串（如 "30.00"）：展示直接用它，
 * 需要求和时走 utils/amount 的 BigInt 分精确计算（sumAmounts 等），绝不当 number 转——
 * 浮点会丢分，丢的就是钱。</p>
 */
import { multiplyAmount } from '../../../utils/amount'

/** 购物车条目。失效条目（商品下架/删除、规格停用）只有 unavailableReason 有值。 */
export interface CartItem {
  /** 当前可购买数量的上限。旧版接口可能省略此字段。 */
  maxQuantity?: number
  itemId: string
  skuId: string
  productId: string | null
  productTitle: string | null
  coverUrl: string | null
  skuName: string | null
  /** 现金单价；为 null 表示不支持现金购买。 */
  priceAmount: string | null
  /** 积分单价；为 null 表示不支持积分购买。 */
  pricePoints: number | null
  quantity: number
  merchantId: string | null
  merchantName: string | null
  /** 店铺头像：店铺自己设的，没设时是店主的个人头像；两者都没有时为 null，展示层画首字头像。 */
  merchantAvatarUrl: string | null
  available: boolean
  unavailableReason: string | null
}

/**
 * 按商户分组的一组条目。
 *
 * <p>merchantId 为空串的是"失效商品"组：失效条目的 merchantId 是 null，
 * 它们没有店可归，单独沉底成一组（对齐淘宝的失效宝贝区块）。</p>
 */
export interface CartGroup {
  merchantId: string
  merchantName: string | null
  merchantAvatarUrl: string | null
  items: CartItem[]
}

/**
 * 按商户分组，保持接口下发的先后序（首次出现的商户先排）。
 * 不在前端重排——后端给什么顺序就是什么顺序，各排各的迟早分叉。
 */
export function groupCartByMerchant(items: CartItem[]): CartGroup[] {
  const groups = new Map<string, CartGroup>()
  for (const item of items) {
    const key = item.merchantId ?? ''
    let group = groups.get(key)
    if (!group) {
      group = { merchantId: key, merchantName: item.merchantName, merchantAvatarUrl: item.merchantAvatarUrl, items: [] }
      groups.set(key, group)
    }
    group.items.push(item)
  }
  return [...groups.values()]
}

/** 行小计（现金）：单价 × 数量，精确到分。 */
export function cartLineAmount(item: CartItem): string | null {
  return item.priceAmount === null ? null : multiplyAmount(item.priceAmount, item.quantity)
}

/** 行小计（积分）：单价 × 数量；不支持积分时为 null。 */
export function cartLinePoints(item: CartItem): number | null {
  return item.pricePoints === null ? null : item.pricePoints * item.quantity
}
