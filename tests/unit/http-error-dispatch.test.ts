import { apiProblem } from '../fixtures/api-problem'
/**
 * HTTP 错误分发规则测试。
 *
 * 直接测试纯函数 dispatchHttpError —— 它是 plugins/http-errors.client.ts
 * 真正的"哪个 code 弹什么 toast"逻辑。把 plugin 拆出来后，这里不再需要桩
 * defineNuxtPlugin 或 import 整个 Nuxt runtime。
 *
 * 覆盖：401 已登录 / 401 未登录 / 401 silent / auth.access_expired / auth.refresh_rejected 与会话结束的一次提示 / 403 / 429（带与不带后端文案）
 * / 0（网络）/ 5xx / 其他业务码 / silent 跳过。
 */
import { ref } from 'vue'
import { ApiError } from '../../app/services/http'
import {
  announceSessionEnded,
  dispatchHttpError,
  type ErrorDispatchDeps,
  type FeedbackLike
} from '../../app/services/httpErrorDispatch'

interface ToastCall { variant: 'success' | 'error' | 'warning' | 'info'; input: unknown }

function makeFeedback(): { feedback: FeedbackLike; calls: ToastCall[] } {
  const calls: ToastCall[] = []
  const feedback: FeedbackLike = {
    success: (input) => { calls.push({ variant: 'success', input }) },
    error:   (input) => { calls.push({ variant: 'error', input }) },
    warning: (input) => { calls.push({ variant: 'warning', input }) },
    info:    (input) => { calls.push({ variant: 'info', input }) }
  }
  return { feedback, calls }
}

function makeDeps(authed: boolean) {
  const { feedback, calls } = makeFeedback()
  const isAuthenticated = ref(authed)
  const logout = vi.fn(() => { isAuthenticated.value = false })
  const openAuthDialog = vi.fn()
  const deps: ErrorDispatchDeps = {
    feedback,
    isAuthenticated,
    logout,
    openAuthDialog,
    t: (key: string) => `i18n:${key}`
  }
  return { deps, calls, logout, openAuthDialog, isAuthenticated }
}

function err(status: number, message = '', mutate?: (e: ApiError) => void, code = ''): ApiError {
  const problem = message ? apiProblem(status, code || 'api.request_failed', message) : null
  const e = new ApiError(status, message, code, problem)
  mutate?.(e)
  return e
}

describe('dispatchHttpError', () => {
  it('401 while authed: logout + warn loginExpired + open login dialog', () => {
    const { deps, calls, logout, openAuthDialog, isAuthenticated } = makeDeps(true)
    dispatchHttpError(err(401, 'token expired'), deps)
    expect(logout).toHaveBeenCalledTimes(1)
    expect(isAuthenticated.value).toBe(false)
    expect(openAuthDialog).toHaveBeenCalledWith('login')
    expect(calls).toEqual([
      { variant: 'warning', input: { title: 'i18n:feedback.loginExpired' } }
    ])
  })

  it('401 while guest: warn loginRequired without opening dialog', () => {
    const { deps, calls, logout, openAuthDialog } = makeDeps(false)
    dispatchHttpError(err(401, 'unauthenticated'), deps)
    expect(logout).not.toHaveBeenCalled()
    expect(openAuthDialog).not.toHaveBeenCalled()
    expect(calls).toEqual([
      { variant: 'warning', input: { title: 'i18n:feedback.loginRequired' } }
    ])
  })

  it('does not revoke an existing user session when password login is rejected', () => {
    const { deps, logout, openAuthDialog } = makeDeps(true)
    dispatchHttpError(err(401, '账号或密码错误', undefined, 'auth.invalid_credentials'), deps)
    expect(logout).not.toHaveBeenCalled()
    expect(openAuthDialog).not.toHaveBeenCalled()
  })

  it('401 silent while authed: still logs out but skips toast / dialog', () => {
    const { deps, calls, logout, openAuthDialog } = makeDeps(true)
    dispatchHttpError(err(401, 'token expired', (e) => { e.silent = true }), deps)
    expect(logout).toHaveBeenCalledTimes(1)
    expect(openAuthDialog).not.toHaveBeenCalled()
    expect(calls).toEqual([])
  })

  it('401 silent while guest: skips toast entirely', () => {
    const { deps, calls } = makeDeps(false)
    dispatchHttpError(err(401, '', (e) => { e.silent = true }), deps)
    expect(calls).toEqual([])
  })

  it('auth.refresh_rejected: leaves the ended session to the refresh coordinator, which already cleaned up and said so', () => {
    for (const authed of [true, false]) {
      const { deps, calls, logout, openAuthDialog } = makeDeps(authed)
      dispatchHttpError(err(401, '登录状态已失效，请重新登录', undefined, 'auth.refresh_rejected'), deps)
      // 本地还登录着只可能是刷新途中换了人：不能替新会话登出
      expect(logout).not.toHaveBeenCalled()
      expect(openAuthDialog).not.toHaveBeenCalled()
      expect(calls).toEqual([])
    }
  })

  it('auth.access_expired while still signed in: the session did not end, so say it expired', () => {
    const { deps, calls } = makeDeps(true)
    dispatchHttpError(err(401, '登录状态已过期', undefined, 'auth.access_expired'), deps)
    expect(calls).toEqual([
      { variant: 'warning', input: { title: 'i18n:feedback.loginExpired' } }
    ])
  })

  it('auth.access_expired after the coordinator ended the session: never says "please log in"', () => {
    const { deps, calls } = makeDeps(false)
    dispatchHttpError(err(401, '登录状态已过期', undefined, 'auth.access_expired'), deps)
    expect(calls).toEqual([])
  })

  it('announces an ended session once: clears it and says it expired', () => {
    const { deps, calls, logout, openAuthDialog } = makeDeps(true)
    announceSessionEnded(deps)
    expect(logout).toHaveBeenCalledTimes(1)
    expect(openAuthDialog).not.toHaveBeenCalled()
    expect(calls).toEqual([
      { variant: 'warning', input: { title: 'i18n:feedback.loginExpired' } }
    ])
  })

  it('403: error toast with forbidden copy', () => {
    const { deps, calls } = makeDeps(true)
    dispatchHttpError(err(403, 'denied'), deps)
    expect(calls).toEqual([
      { variant: 'error', input: { title: 'i18n:feedback.forbidden' } }
    ])
  })

  it('content.rating_restricted: leaves the content rating gate to the detail page', () => {
    const { deps, calls, openAuthDialog, logout } = makeDeps(false)
    dispatchHttpError(err(403, 'content rating restricted', undefined, 'content.rating_restricted'), deps)
    expect(calls).toEqual([])
    expect(openAuthDialog).not.toHaveBeenCalled()
    expect(logout).not.toHaveBeenCalled()
  })

  it('429: warning toast keeps backend message when present', () => {
    const { deps, calls } = makeDeps(true)
    dispatchHttpError(err(429, '操作过于频繁'), deps)
    expect(calls).toEqual([
      { variant: 'warning', input: { title: '操作过于频繁' } }
    ])
  })

  it('429 without backend message: falls back to i18n rateLimited', () => {
    const { deps, calls } = makeDeps(true)
    dispatchHttpError(err(429, ''), deps)
    expect(calls).toEqual([
      { variant: 'warning', input: { title: 'i18n:feedback.rateLimited' } }
    ])
  })

  it('code 0 (network): error toast with network copy', () => {
    const { deps, calls } = makeDeps(true)
    dispatchHttpError(err(0, ''), deps)
    expect(calls).toEqual([
      { variant: 'error', input: { title: 'i18n:feedback.network' } }
    ])
  })

  it('5xx: error toast with serverError copy regardless of backend message', () => {
    const { deps, calls } = makeDeps(true)
    dispatchHttpError(err(503, 'upstream gone'), deps)
    expect(calls).toEqual([
      { variant: 'error', input: { title: 'i18n:feedback.serverError' } }
    ])
  })

  it('non-401 silent: suppresses toast entirely', () => {
    const { deps, calls } = makeDeps(true)
    dispatchHttpError(err(500, 'boom', (e) => { e.silent = true }), deps)
    expect(calls).toEqual([])
  })

  it('other business error: shows backend message verbatim', () => {
    const { deps, calls } = makeDeps(true)
    dispatchHttpError(err(400, '昵称已被占用'), deps)
    expect(calls).toEqual([
      { variant: 'error', input: '昵称已被占用' }
    ])
  })
})
