/**
 * 管理员视角守卫的 composable 工具。
 *
 * 鉴权权威性：后端接口本就受 ADMIN/SUPER_ADMIN 保护，前端只是做导航/UI 层
 * 的乐观判断（隐藏入口 / 提前重定向 / 显示 403 提示），减少误请求。任何
 * 敏感动作仍以后端校验为准。
 *
 * 暴露：
 *   - `isAdmin` —— 直接转发 useAuthSession().isAdmin，方便 admin 组件单点 import。
 *   - `requireAdmin()` —— middleware 风格函数：未登录 → 弹登录框 + 回首页；
 *      已登录但非管理员 → 直接回首页。返回 navigateTo 结果或 undefined。
 */
import { navigateTo } from '#imports'
import { useAuthDialog } from '../auth/useAuthDialog'
import { useAuthSession } from '../auth/useAuthSession'

export function useAdminGuard() {
  const { isAuthenticated, isAdmin } = useAuthSession()

  function requireAdmin() {
    if (isAdmin.value) return
    if (import.meta.server) return

    if (!isAuthenticated.value) {
      const { openAuthDialog } = useAuthDialog()
      openAuthDialog('login')
    }
    return navigateTo('/')
  }

  return {
    isAdmin,
    requireAdmin
  }
}
