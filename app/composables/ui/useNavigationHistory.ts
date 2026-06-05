/**
 * 应用内滚动位置缓存（共享单例）。
 *
 * 问题：项目滚动容器是 [data-testid="app-content"]（AppShell 里的 <main>），
 * window 滚动量始终是 0；vue-router 默认的 savedPosition 拿到的也是 window 坐标，
 * 浏览器前进/后退还原时永远落到 0，"返回列表"看起来就是回到顶部。
 *
 * 这里以 fullPath 为 key 记录 main.scrollTop。
 *   - navigation-history.client.ts 在 router.beforeEach 时写入
 *   - router.options.ts 的 scrollBehavior 在 popstate（savedPosition 非 null）时取出并消费
 *
 * 不用 sessionStorage：滚动量是页面内瞬时状态，刷新整个 SPA 后用户期望从顶部开始，
 * 不需要跨刷新留存。
 *
 * SSR 安全：state 只在客户端写入（plugin 是 *.client.ts；scrollBehavior 在 SSR 阶段
 * 不会调用）。多个 SSR 请求之间不会互相串。
 */
import { reactive } from 'vue'

/** fullPath → main 的 scrollTop。 */
const scrollMap = reactive<Record<string, number>>({})

function recordScroll(fullPath: string, top: number) {
  scrollMap[fullPath] = top
}

/** 取出并清掉记录——用过即弃，避免"曾经停过 200，往下滑到顶，再返回又跳回 200"。 */
function consumeScroll(fullPath: string): number | undefined {
  if (!(fullPath in scrollMap)) return undefined
  const v = scrollMap[fullPath]
  delete scrollMap[fullPath]
  return v
}

export function useNavigationHistory() {
  return {
    recordScroll,
    consumeScroll
  }
}
