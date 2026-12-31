/**
 * B6 刷新协调器单测：单飞、auth.access_expired 重放一次、auth.refresh_rejected 会话失效回调、跨标签代次广播。
 */
import { describe, expect, it, vi } from 'vitest'
import { createRefreshCoordinator, type RefreshScope } from '../../app/services/auth/refreshCoordinator'
import { ApiError } from '../../app/services/http'

function expiredError(): ApiError {
  return new ApiError(401, '登录状态已过期', 'auth.access_expired')
}

function rejectedError(): ApiError {
  return new ApiError(401, '登录状态已失效，请重新登录', 'auth.refresh_rejected')
}

function makeDeps(refreshImpl: () => Promise<'refreshed' | 'rejected'>) {
  const onSessionInvalid = vi.fn()
  return {
    deps: { refresh: vi.fn(refreshImpl), onSessionInvalid },
    onSessionInvalid
  }
}

describe('createRefreshCoordinator', () => {
  it('two tabs serialize rotation and the waiting tab reuses the shared cookies', async () => {
    let tail: Promise<unknown> = Promise.resolve()
    const exclusive = <T>(operation: () => Promise<T>): Promise<T> => {
      const next = tail.then(operation)
      tail = next.catch(() => undefined)
      return next
    }
    let active = false
    const refresh = vi.fn(async () => { active = true; return 'refreshed' as const })
    const deps = { refresh, exclusive, isSessionCurrent: async () => active, onSessionInvalid: vi.fn() }
    const first = createRefreshCoordinator({}, deps)
    const second = createRefreshCoordinator({}, deps)
    try {
      await Promise.all([first.refreshOnce(), second.refreshOnce()])
      expect(refresh).toHaveBeenCalledTimes(1)
    } finally { first.close(); second.close() }
  })

  it('does not replay an old write after logout or account change', async () => {
    let key = 'before'
    const coordinator = createRefreshCoordinator({}, {
      refresh: async () => { key = 'after'; return 'refreshed' },
      sessionKey: () => key, onSessionInvalid: vi.fn()
    })
    const request = vi.fn(async () => { throw expiredError() })
    try {
      await expect(coordinator.withRefresh(request)).rejects.toMatchObject({ name: 'AbortError' })
      expect(request).toHaveBeenCalledTimes(1)
    } finally { coordinator.close() }
  })

  it('handles a thrown HTTP auth.refresh_rejected like a terminal rejection', async () => {
    const onSessionInvalid = vi.fn()
    const coordinator = createRefreshCoordinator({}, {
      refresh: async () => { throw rejectedError() }, onSessionInvalid
    })
    try {
      await expect(coordinator.refreshOnce()).rejects.toMatchObject({ code: 'auth.refresh_rejected' })
      expect(onSessionInvalid).toHaveBeenCalledTimes(1)
    } finally { coordinator.close() }
  })
  it('refreshes once and replays the original request exactly once on auth.access_expired', async () => {
    const { deps } = makeDeps(() => Promise.resolve('refreshed'))
    const scope: RefreshScope = {}
    const coordinator = createRefreshCoordinator(scope, deps)

    let calls = 0
    const request = vi.fn(async () => {
      calls += 1
      if (calls === 1) throw expiredError()
      return 'ok'
    })

    await expect(coordinator.withRefresh(request)).resolves.toBe('ok')
    expect(request).toHaveBeenCalledTimes(2)
    expect(deps.refresh).toHaveBeenCalledTimes(1)
    expect(scope.refreshGeneration).toBe(1)
  })

  it('shares a single in-flight refresh across concurrent 40101s (single-flight)', async () => {
    let release: (value: 'refreshed' | 'rejected') => void = () => {}
    const gate = new Promise<'refreshed' | 'rejected'>((resolve) => { release = resolve })
    const { deps } = makeDeps(() => gate)
    const coordinator = createRefreshCoordinator({}, deps)

    const first = coordinator.withRefresh(async () => { throw expiredError() })
    const second = coordinator.withRefresh(async () => 'second-ok')

    release('refreshed')
    // first 的重放再次抛 auth.access_expired → 不再二次刷新，把错误上抛。
    await expect(first).rejects.toMatchObject({ code: 'auth.access_expired' })
    await expect(second).resolves.toBe('second-ok')
    expect(deps.refresh).toHaveBeenCalledTimes(1)
  })

  it('does not refresh twice when the replay also hits auth.access_expired', async () => {
    const { deps } = makeDeps(() => Promise.resolve('refreshed'))
    const coordinator = createRefreshCoordinator({}, deps)

    const request = vi.fn(async () => { throw expiredError() })
    await expect(coordinator.withRefresh(request)).rejects.toBeInstanceOf(ApiError)
    expect(request).toHaveBeenCalledTimes(2)
    expect(deps.refresh).toHaveBeenCalledTimes(1)
  })

  it('invokes onSessionInvalid and surfaces the error when refresh is rejected', async () => {
    const { deps, onSessionInvalid } = makeDeps(() => Promise.resolve('rejected'))
    const coordinator = createRefreshCoordinator({}, deps)

    const request = vi.fn(async () => { throw expiredError() })
    await expect(coordinator.withRefresh(request)).rejects.toMatchObject({ code: 'auth.access_expired' })
    expect(onSessionInvalid).toHaveBeenCalledTimes(1)
    // 被拒后不重放。
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('leaves non-auth.access_expired errors untouched without refreshing', async () => {
    const { deps } = makeDeps(() => Promise.resolve('refreshed'))
    const coordinator = createRefreshCoordinator({}, deps)

    const forbidden = new ApiError(403, 'forbidden', 'api.forbidden')
    await expect(coordinator.withRefresh(async () => { throw forbidden }))
      .rejects.toBe(forbidden)
    expect(deps.refresh).not.toHaveBeenCalled()
  })

  it('propagates refresh infrastructure failures without replaying', async () => {
    const { deps, onSessionInvalid } = makeDeps(() => Promise.reject(new ApiError(503, '服务暂不可用', 'api.unavailable')))
    const coordinator = createRefreshCoordinator({}, deps)

    const request = vi.fn(async () => { throw expiredError() })
    await expect(coordinator.withRefresh(request)).rejects.toMatchObject({ status: 503 })
    // 基础设施故障不是会话失效：不触发登出回调，也不重放。
    expect(onSessionInvalid).not.toHaveBeenCalled()
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('recognizes auth.refresh_rejected as terminal refresh rejection', () => {
    const coordinator = createRefreshCoordinator({}, { refresh: vi.fn(), onSessionInvalid: vi.fn() })
    expect(coordinator.isRefreshRejected(rejectedError())).toBe(true)
    expect(coordinator.isRefreshRejected(expiredError())).toBe(false)
    expect(coordinator.isRefreshRejected(new Error('plain'))).toBe(false)
  })
})

describe('boot refresh decision (B6 session hint)', () => {
  it('attempts recovery only with a hint cookie and no current user', async () => {
    const { shouldAttemptBootRefresh } = await import('../../app/services/auth/bootRefresh')
    expect(shouldAttemptBootRefresh(true, null)).toBe(true)
    expect(shouldAttemptBootRefresh(true, undefined)).toBe(true)
    expect(shouldAttemptBootRefresh(false, null)).toBe(false)
    expect(shouldAttemptBootRefresh(true, { id: '7' })).toBe(false)
  })

  it('asks the backend for the session during server rendering only when the access cookie came along', async () => {
    const { carriesAccessCookie } = await import('../../app/services/auth/bootRefresh')
    expect(carriesAccessCookie(undefined)).toBe(false)
    // 游客也可能带着主题、语言之类的 cookie
    expect(carriesAccessCookie('euframe_theme=dark; i18n_redirected=zh-CN')).toBe(false)
    // 访问令牌过期被浏览器丢了，只剩提示：服务端刷新不了，交给浏览器启动后恢复
    expect(carriesAccessCookie('euframe_session_hint=1')).toBe(false)
    expect(carriesAccessCookie('euframe_token=')).toBe(false)
    expect(carriesAccessCookie('euframe_theme=dark; euframe_token=abc.def.ghi')).toBe(true)
    expect(carriesAccessCookie('euframe_token=abc.def.ghi')).toBe(true)

    const { carriesSessionHintCookie } = await import('../../app/services/auth/bootRefresh')
    expect(carriesSessionHintCookie(undefined)).toBe(false)
    expect(carriesSessionHintCookie('euframe_theme=dark')).toBe(false)
    expect(carriesSessionHintCookie('euframe_session_hint=')).toBe(false)
    expect(carriesSessionHintCookie('euframe_theme=dark; euframe_session_hint=1')).toBe(true)
  })

  it('checks the session after a tab switch only when there is a session to check', async () => {
    const { shouldSynchronizeSession } = await import('../../app/services/auth/bootRefresh')
    // 游客：没有用户、浏览器里也没有提示 cookie，不去问服务器
    expect(shouldSynchronizeSession(false, null)).toBe(false)
    expect(shouldSynchronizeSession(false, undefined)).toBe(false)
    // 别的标签页登录了：提示 cookie 已经写下
    expect(shouldSynchronizeSession(true, null)).toBe(true)
    // 这个标签页登录着：可能已在别处退出，要核对
    expect(shouldSynchronizeSession(false, { id: '7' })).toBe(true)
    expect(shouldSynchronizeSession(true, { id: '7' })).toBe(true)
  })
})
