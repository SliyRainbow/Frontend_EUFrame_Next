/**
 * 路由滚动 buffer：router scrollBehavior（写入）↔ pageTransition.onBeforeEnter（读取）
 * 之间的单槽通道。
 *
 * 为什么不能直接在 scrollBehavior 里改 main.scrollTop：
 *   AppShell 用单一 <main> 作为滚动容器，跨页面共享。pageTransition 是 mode:'out-in' +
 *   纯 opacity 淡入淡出，旧页面在 leave-active(180ms) 期间仍渲染在同一个滚动容器里。
 *   这个窗口内任何 scrollTop 改动都会被用户当成"旧页面突然跳位"看见——也就是
 *   "看到列表顶 / 简介区 / 首页顶在淡出"那种残影。
 *
 *   page:finish 不是正确的时机：Nuxt 的 Suspense 在 out-in 下并不会等旧组件卸载才 resolve，
 *   page:finish 实际可能在旧组件还在 leave-active 时就触发了。
 *
 *   onBeforeEnter 是 Vue Transition 给的精确时机：旧组件已彻底 unmount，新组件挂载完成、
 *   但仍处于 enter-from（opacity:0）状态——滚动容器对用户不可见，scrollTop 怎么改都没痕迹。
 *
 * 流程：
 *   1) scrollBehavior 收到目标位置时，写到 buffer 并 return false（跳过 vue-router 默认滚动）
 *   2) onBeforeEnter 读 buffer，把目标 scrollTop 应用到 main，并启动 ResizeObserver 校准
 *
 * SSR 安全：buffer 只在客户端读写。SSR 阶段不会调到 onBeforeEnter；scrollBehavior 也不会
 * 在 SSR 阶段被 vue-router 调用。
 */

export interface PendingScroll {
  /** 目标 scrollTop。null 表示不设目标（例如 hash 跳转已自行处理）。 */
  top: number | null
  /** 是否需要在 DOM 高度异步撑开期间持续追校（列表瀑布流返回的关键场景）。 */
  calibrate: boolean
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
