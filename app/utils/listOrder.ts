/**
 * 乐观更新失败、要把一项放回列表时用的排序：与服务端列表同一个顺序，放回去就在它该在的位置——
 * 按下标放回不行，期间别的项可能已经增删过了。
 */

/** 十进制 id 按数值比较（位数先比，再逐位），超过 2^53 也准。 */
export function compareDecimalIds(left: string, right: string): number {
  if (left.length !== right.length) return left.length - right.length
  return left < right ? -1 : left > right ? 1 : 0
}

/** 时间倒序，同一时刻 id 大的在前——服务端 ORDER BY at DESC, id DESC。 */
export function newestFirst<T>(at: (item: T) => string, id: (item: T) => string): (left: T, right: T) => number {
  return (left, right) => (Date.parse(at(right)) || 0) - (Date.parse(at(left)) || 0) || compareDecimalIds(id(right), id(left))
}

/** 把一项按顺序放回；列表里已经有它（期间重新取过）就原样返回。 */
export function reinsert<T>(items: readonly T[], item: T, sameItem: (left: T, right: T) => boolean, order: (left: T, right: T) => number): T[] {
  if (items.some(existing => sameItem(existing, item))) return [...items]
  return [...items, item].sort(order)
}
