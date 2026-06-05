/**
 * 滚动位置记录器。
 *
 * 监听 router.beforeEach：在离开当前页前，把 [data-testid="app-content"] 的
 * scrollTop 存到 useNavigationHistory().scrollMap[from.fullPath]。
 * —— 之后用户返回这一页时，router.options.ts 的 scrollBehavior 查表还原。
 *
 * 仅在客户端运行：
 *   - 文件名 *.client.ts，Nuxt 自动只在浏览器侧加载，不需要 import.meta.client 守卫。
 *   - SSR 阶段没有 main 元素也没有 history 可言，运行也是空操作。
 */
import { useNavigationHistory } from '../composables/ui/useNavigationHistory'

const SCROLL_CONTAINER = '[data-testid="app-content"]'

export default defineNuxtPlugin((nuxtApp) => {
  const router = nuxtApp.$router as ReturnType<typeof import('vue-router').useRouter>
  if (!router) return

  const history = useNavigationHistory()

  router.beforeEach((_to, from) => {
    // 首屏 hydrate 时 from 是 START_LOCATION，matched 为空，跳过避免污染表。
    if (from.matched.length === 0) return
    const main = document.querySelector<HTMLElement>(SCROLL_CONTAINER)
    if (main) history.recordScroll(from.fullPath, main.scrollTop)
  })
})
