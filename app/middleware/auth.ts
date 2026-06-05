/**
 * 登录守卫：用于 /account/* 等需要登录才能访问的页面。
 *
 * 鉴权改 cookie 后的判定路径：
 *   1. SSR：plugins/auth-session.ts 已经透传 cookie 调过 /api/users/me，
 *      把 user 写进 useState。这里读 useAuthSession().isAuthenticated 即可。
 *   2. 客户端 hydrate：useState 从 SSR payload 继承，依然有值。
 *   3. 客户端硬刷新登录失效：plugin 也会跑（server side），SSR 看到 cookie 失效
 *      会让 user=null，middleware 拦截。
 *   4. SPA 内部路由切换：上一次的 useState 还在内存，直接用。
 *
 * 与之前 localStorage 方案的关键区别：不再有"middleware 早于 hydrate"的时序坑。
 */
import { defineNuxtRouteMiddleware, navigateTo } from '#imports'
import { useAuthDialog } from '../composables/auth/useAuthDialog'
import { useAuthSession } from '../composables/auth/useAuthSession'

export default defineNuxtRouteMiddleware(() => {
  const { isAuthenticated } = useAuthSession()
  if (isAuthenticated.value) return

  // 服务端不弹对话框 / 不重定向（避免破坏 SSR 的页面渲染）；
  // 让客户端 hydrate 后再次走中间件时统一处理。
  if (import.meta.server) return

  const { openAuthDialog } = useAuthDialog()
  openAuthDialog('login')
  return navigateTo('/')
})
