import type { RouterConfig } from '@nuxt/schema'
import { useNavigationHistory } from './composables/ui/useNavigationHistory'
import { prefersReducedMotion } from './composables/ui/useReducedMotion'
import { setPendingScroll } from './utils/pageScrollBuffer'
import { resolveRouteLayout } from './utils/routeTransition'
import { applyPendingLayoutScroll } from './utils/layoutScroll'

export default <RouterConfig>{
  scrollBehavior(to, from, savedPosition) {
    const layout = resolveRouteLayout(to)
    // 同页锚点不会重新挂载页面，必须直接滚动当前外壳；跨页仍等新页面入场后处理。
    if (to.hash) {
      setPendingScroll({ top: null, calibrate: false, layout })
      if (to.path === from.path && layout === resolveRouteLayout(from) && typeof document !== 'undefined') {
        const reducedMotion = prefersReducedMotion()
        applyPendingLayoutScroll(document, to.hash, reducedMotion ? 'instant' : 'smooth')
      }
      return false
    }

    // popstate（前进/后退）：用记录过的 main.scrollTop 还原；列表瀑布流场景需要校准
    if (savedPosition) {
      const { consumeScroll } = useNavigationHistory()
      const recorded = consumeScroll(to.fullPath)
      const top = recorded ?? savedPosition.top ?? 0
      setPendingScroll({ top, calibrate: true, layout })
      return false
    }

    // 正向导航：新页面归零
    setPendingScroll({ top: 0, calibrate: false, layout })
    return false
  }
}
