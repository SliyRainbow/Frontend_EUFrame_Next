import type { RouterConfig } from '@nuxt/schema'
import { useNavigationHistory } from './composables/ui/useNavigationHistory'
import { setPendingScroll } from './utils/page-scroll-buffer'
import { resolveRouteLayout } from './utils/route-transition'

export default <RouterConfig>{
  scrollBehavior(to, _from, savedPosition) {
    const layout = resolveRouteLayout(to)
    // popstate（前进/后退）：用记录过的 main.scrollTop 还原；列表瀑布流场景需要校准
    if (savedPosition) {
      if (to.hash) {
        // pop + hash 的边角情况：onBeforeEnter 里再用 hash 选择器定位
        setPendingScroll({ top: null, calibrate: false, layout })
        return false
      }
      const { consumeScroll } = useNavigationHistory()
      const recorded = consumeScroll(to.fullPath)
      const top = recorded ?? savedPosition.top ?? 0
      setPendingScroll({ top, calibrate: true, layout })
      return false
    }

    // 锚点跳转：把 hash 信息留给 onBeforeEnter 处理（它能精确算出 main 内偏移）
    if (to.hash) {
      setPendingScroll({ top: null, calibrate: false, layout })
      return false
    }

    // 正向导航：新页面归零
    setPendingScroll({ top: 0, calibrate: false, layout })
    return false
  }
}
