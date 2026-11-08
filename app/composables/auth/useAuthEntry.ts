import { onMounted } from 'vue'
import { useRoute, useRouter } from '#imports'
import { safeInternalRoute } from '../ui/useSafeUrl'
import { useAuthDialog } from './useAuthDialog'
import { useAuthSession } from './useAuthSession'
import type { AuthPageMode } from './useAuthNavigation'

/**
 * /auth/login|register|forgot-password 三个路由的入口逻辑。
 *
 * 登录已经统一成弹窗，这三个页面不再渲染任何登录表单，只保留下来兜住
 * 直达链接、QQ 登录失败回跳和受保护路由的中间件重定向：
 * 挂载后打开对应模式的弹窗，并把地址栏交还给首页——首页在弹窗后面当背景，
 * 用户关掉弹窗也不会停在一个空白页上。登录成功要去的地方记在弹窗状态里。
 */
export function useAuthEntry(mode: AuthPageMode) {
  const route = useRoute()
  const router = useRouter()
  const { isAuthenticated } = useAuthSession()
  const { openAuthDialog } = useAuthDialog()

  onMounted(() => {
    const redirect = typeof route.query.redirect === 'string'
      ? safeInternalRoute(route.query.redirect)
      : ''

    // 启动时的静默刷新已经恢复了会话（SSR 只看到匿名）：没必要再弹登录，直接去目标页
    if (isAuthenticated.value) {
      void router.replace(redirect || '/')
      return
    }

    openAuthDialog(mode, { redirect })
    if (route.path !== '/') void router.replace('/')
  })
}
