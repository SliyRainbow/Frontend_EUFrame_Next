import type { RouterConfig } from '@nuxt/schema'
import { useNavigationHistory } from './composables/ui/useNavigationHistory'
import { setPendingScroll } from './utils/page-scroll-buffer'

/**
 * 全局路由滚动行为。
 *
 * 为什么需要自定义：AppShell 用 `<main class="overflow-auto">` 作为真正的滚动容器，
 * 外层是 `h-screen overflow-hidden`，window 本身不会滚动。Vue Router 默认的
 * scrollBehavior 只会调用 window.scrollTo，对这套布局是 no-op。
 *
 * ── 时序设计（重点） ───────────────────────────────────────────────────
 * pageTransition: { mode: 'out-in', name: 'page' } + 单一共享 <main> 滚动容器。
 *
 * 错觉：可以在 scrollBehavior 里同步改 main.scrollTop。
 * 现实：旧页面 leave-active(180ms) 期间，<main> 仍渲染旧内容；任何对 scrollTop 的改动
 *      都会让用户看到"旧页面跳到目标位置在淡出"——也就是用户报告的"先回到顶部，
 *      然后过渡，然后切到目标页"那种突兀感。
 *
 * 错觉 2：page:finish 是安全时机。
 * 现实：page:finish 在 Suspense resolve 时就触发，旧组件可能还在 leave-active。
 *      实测就是这样：页面下拉后切换 → 先看到旧页面跳顶 → 再淡出 → 新页面进。
 *
 * 唯一安全的时机是 Vue Transition 在新页面上的 onBeforeEnter——此刻：
 *   - 旧页面已彻底 unmount（mode:'out-in' 保证）
 *   - 新页面已挂载，但 transition class 还是 enter-from（opacity:0）
 *   - 滚动容器对用户不可见，scrollTop 怎么改都没痕迹
 *
 * 所以这里不直接动 main，而是把目标位置写进 page-scroll-buffer，由
 * `app.config.ts` 里 pageTransition.onBeforeEnter 在正确时机消费。
 *
 * scrollBehavior 返回 false：告诉 vue-router"我自己处理滚动"，否则它会试图调
 * window.scrollTo（在我们的布局里是 no-op，但语义上是噪声）。
 */

export default <RouterConfig>{
  scrollBehavior(to, _from, savedPosition) {
    // popstate（前进/后退）：用记录过的 main.scrollTop 还原；列表瀑布流场景需要校准
    if (savedPosition) {
      if (to.hash) {
        // pop + hash 的边角情况：onBeforeEnter 里再用 hash 选择器定位
        setPendingScroll({ top: null, calibrate: false })
        return false
      }
      const { consumeScroll } = useNavigationHistory()
      const recorded = consumeScroll(to.fullPath)
      const top = recorded ?? savedPosition.top ?? 0
      setPendingScroll({ top, calibrate: true })
      return false
    }

    // 锚点跳转：把 hash 信息留给 onBeforeEnter 处理（它能精确算出 main 内偏移）
    if (to.hash) {
      setPendingScroll({ top: null, calibrate: false })
      return false
    }

    // 正向导航：新页面归零
    setPendingScroll({ top: 0, calibrate: false })
    return false
  }
}
