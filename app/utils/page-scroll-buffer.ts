/**
 * 路由滚动 buffer：router scrollBehavior（写入）↔ pageTransition.onBeforeEnter（读取）
 * 之间的单槽通道。
 *
 * 为什么不能直接在 scrollBehavior 里改 main.scrollTop：
 *   AppShell 用单一 <main> 作为跨页面共享的滚动容器。scrollBehavior 执行时新页面尚未完成
 *   挂载，立即修改会让旧页面先跳到目标位置。页面视觉动画已经关闭，但仍使用 out-in 的
 *   生命周期顺序，确保旧页面卸载、新页面挂载后再应用滚动位置。
 *
 *   page:finish 不是正确的时机：Nuxt 的 Suspense 在 out-in 下并不会等旧组件卸载才 resolve，
 *   page:finish 实际可能在旧组件还在 leave-active 时就触发了。
 *
 *   onEnter 才是精确时机：旧组件已彻底 unmount，新页面元素已经插进 main（Vue 的 beforeEnter
 *   在 hostInsert 之前，那时容器还是空的，正数 scrollTop 会被浏览器夹回 0），而 GSAP 淡入
 *   尚未开始，位置调整不会被用户看到。
 *
 * 流程：
 *   1) scrollBehavior 收到目标位置时，写到 buffer 并 return false（跳过 vue-router 默认滚动）
 *   2) onEnter 读 buffer，把目标 scrollTop 应用到 main，并启动 ResizeObserver 校准
 *
 * SSR 安全：buffer 只在客户端读写。SSR 阶段不会调到 onBeforeEnter；scrollBehavior 也不会
 * 在 SSR 阶段被 vue-router 调用。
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
