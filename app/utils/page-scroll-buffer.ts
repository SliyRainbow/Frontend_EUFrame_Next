/**
 * 在客户端的路由滚动策略与页面入场钩子之间传递待恢复位置。
 *
 * 新页面插入共享滚动容器后再应用位置，避免旧页面跳动；恢复目标包含所属布局和异步高度校准标记。
 */

export interface PendingScroll {
  /** 目标 scrollTop。null 表示不设目标（例如 hash 跳转已自行处理）。 */
  top: number | null
  /** 是否需要在 DOM 高度异步撑开期间持续追校（列表瀑布流返回的关键场景）。 */
  calibrate: boolean
  /** 目标路由的 layout；恢复只能在这个 layout 自己的滚动壳内消费。 */
  layout: string | false
}

let buffer: PendingScroll | null = null

export function setPendingScroll(next: PendingScroll | null) {
  buffer = next
}

export function takePendingScroll(): PendingScroll | null {
  const v = buffer
  buffer = null
  return v
}

export function peekPendingScroll(): PendingScroll | null {
  return buffer
}
