/**
 * 会话刷新协调器（B6）：access 过期（业务码 40101）后的单飞刷新与请求重放。
 *
 * 职责与边界：
 * - 同一时刻至多一个 /api/auth/refresh 在途（single-flight）；并发 40101 共享同一 promise。
 * - 刷新成功后重放原请求恰好一次；重放再失败按普通错误上抛，绝不递归刷新。
 * - 刷新被拒（40102）→ 会话彻底失效，触发回调让应用层走登出/引导重登。
 * - 跨标签页：BroadcastChannel 广播刷新代次，其他标签收到后作废本地代次，
 *   下一次请求发现 cookie 已换，自然使用新 access（HttpOnly cookie 由浏览器共享）。
 * - 归属：协调器状态挂在传入的 scope 对象上（生产传 useNuxtApp() 返回的应用实例），
 *   与项目“禁止模块级可变状态”的 SSR 约定一致；SSR 不启用刷新（无并发标签页概念）。
 */
import { ApiError } from '../http'
import { ACCESS_EXPIRED_CODE, REFRESH_REJECTED_CODE, type RefreshResult } from './auth-service'

export interface RefreshCoordinatorDeps {
  /** 实际调用 /api/auth/refresh 的函数；单测注入桩。 */
  refresh: () => Promise<RefreshResult>
  /** 刷新被拒（会话失效）时触发；应用层负责登出与引导。 */
  onSessionInvalid: () => void
  /** Browser-wide exclusion and a cookie-backed probe run together inside the lock. */
  exclusive?: (operation: () => Promise<RefreshResult>) => Promise<RefreshResult>
  isSessionCurrent?: () => Promise<boolean>
  sessionKey?: () => string
}

export interface RefreshScope {
  inFlightRefresh?: Promise<RefreshResult>
  /** 单调递增的刷新代次；每次成功刷新 +1，用于跨标签作废。 */
  refreshGeneration?: number
}

export const REFRESH_BROADCAST_CHANNEL = 'euframe-auth-refresh'

export function createRefreshCoordinator(scope: RefreshScope, deps: RefreshCoordinatorDeps) {
  let channel: BroadcastChannel | null = null

  function ensureChannel(): BroadcastChannel | null {
    if (typeof BroadcastChannel === 'undefined') return null
    if (channel) return channel
    channel = new BroadcastChannel(REFRESH_BROADCAST_CHANNEL)
    channel.onmessage = (event: MessageEvent) => {
      // 其他标签完成刷新：本地代次对齐。旧代次的协调器在下一次请求时会拿到
      // 新 cookie（浏览器共享 HttpOnly cookie），无需额外动作。
      if (typeof event.data === 'number' && event.data > (scope.refreshGeneration ?? 0)) {
        scope.refreshGeneration = event.data
      }
    }
    return channel
  }

  /** 单飞刷新：并发调用共享同一个在途请求。 */
  function refreshOnce(): Promise<RefreshResult> {
    if (!scope.inFlightRefresh) {
      const expectedSession = deps.sessionKey?.()
      const operation = async () => {
        assertSessionUnchanged(expectedSession)
        // Another tab may have refreshed while this one waited for the lock. Its
        // cookies are already shared, even if the broadcast has not arrived yet.
        if (await deps.isSessionCurrent?.()) return 'refreshed' as const
        return deps.refresh()
      }
      scope.inFlightRefresh = Promise.resolve()
        .then(() => deps.exclusive ? deps.exclusive(operation) : operation())
        .then((result) => {
          assertSessionUnchanged(expectedSession)
          if (result === 'refreshed') {
            scope.refreshGeneration = (scope.refreshGeneration ?? 0) + 1
            ensureChannel()?.postMessage(scope.refreshGeneration)
          } else {
            deps.onSessionInvalid()
          }
          return result
        })
        .catch((error) => {
          if (isRefreshRejected(error) && deps.sessionKey?.() === expectedSession) deps.onSessionInvalid()
          throw error
        })
        .finally(() => {
          scope.inFlightRefresh = undefined
        })
    }
    return scope.inFlightRefresh
  }

  /**
   * 包装一次业务请求：40101（access 过期）→ 单飞刷新 → 重放一次。
   * 其他错误原样上抛；网络失败不触发刷新（不能把基础设施故障当会话过期）。
   */
  async function withRefresh<T>(request: () => Promise<T>): Promise<T> {
    const generation = scope.refreshGeneration ?? 0
    const expectedSession = deps.sessionKey?.()
    try {
      return await request()
    } catch (reason) {
      if (!(reason instanceof ApiError) || reason.code !== ACCESS_EXPIRED_CODE) throw reason
      assertSessionUnchanged(expectedSession)
      const outcome = (scope.refreshGeneration ?? 0) > generation ? 'refreshed' : await refreshOnce()
      if (outcome !== 'refreshed') throw reason
      assertSessionUnchanged(expectedSession)
      // 重放恰好一次；重放产生的任何错误（包括再次 40101）不再刷新。
      return request()
    }
  }

  function assertSessionUnchanged(expected: string | undefined) {
    if (deps.sessionKey?.() !== expected) throw new DOMException('Authentication session changed', 'AbortError')
  }

  /** 判断错误是否“刷新被拒”的会话终态，供错误分发器区分 40101/40102。 */
  function isRefreshRejected(error: unknown): boolean {
    return error instanceof ApiError && error.code === REFRESH_REJECTED_CODE
  }

  function close() {
    channel?.close()
    channel = null
  }

  // Receive broadcasts from the start, including before this tab's first refresh.
  ensureChannel()
  return { refreshOnce, withRefresh, isRefreshRejected, close }
}
