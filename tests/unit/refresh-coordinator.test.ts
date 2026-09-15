/**
 * B6 刷新协调器单测：单飞、40101 重放一次、40102 会话失效回调、跨标签代次广播。
 */
import { describe, expect, it, vi } from 'vitest'
import { createRefreshCoordinator, type RefreshScope } from '../../app/services/auth/refresh-coordinator'
import { ApiError } from '../../app/services/http'

function expiredError(): ApiError {
  return new ApiError(40101, '登录状态已过期', null)
}

function rejectedError(): ApiError {
  return new ApiError(40102, '登录状态已失效，请重新登录', null)
}

function makeDeps(refreshImpl: () => Promise<'refreshed' | 'rejected'>) {
  const onSessionInvalid = vi.fn()
  return {
    deps: { refresh: vi.fn(refreshImpl), onSessionInvalid },
    onSessionInvalid
  }
}

describe('createRefreshCoordinator', () => {
  it('refreshes once and replays the original request exactly once on 40101', async () => {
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
    // first 的重放再次抛 40101 → 不再二次刷新，把错误上抛。
    await expect(first).rejects.toMatchObject({ code: 40101 })
    await expect(second).resolves.toBe('second-ok')
    expect(deps.refresh).toHaveBeenCalledTimes(1)
  })

  it('does not refresh twice when the replay also hits 40101', async () => {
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
    await expect(coordinator.withRefresh(request)).rejects.toMatchObject({ code: 40101 })
    expect(onSessionInvalid).toHaveBeenCalledTimes(1)
    // 被拒后不重放。
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('leaves non-40101 errors untouched without refreshing', async () => {
    const { deps } = makeDeps(() => Promise.resolve('refreshed'))
    const coordinator = createRefreshCoordinator({}, deps)

    const forbidden = new ApiError(403, 'forbidden', null)
    await expect(coordinator.withRefresh(async () => { throw forbidden }))
      .rejects.toBe(forbidden)
    expect(deps.refresh).not.toHaveBeenCalled()
  })

  it('propagates refresh infrastructure failures without replaying', async () => {
    const { deps, onSessionInvalid } = makeDeps(() => Promise.reject(new ApiError(503, '服务暂不可用', null)))
    const coordinator = createRefreshCoordinator({}, deps)

    const request = vi.fn(async () => { throw expiredError() })
    await expect(coordinator.withRefresh(request)).rejects.toMatchObject({ code: 503 })
    // 基础设施故障不是会话失效：不触发登出回调，也不重放。
    expect(onSessionInvalid).not.toHaveBeenCalled()
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('recognizes 40102 as terminal refresh rejection', () => {
    const coordinator = createRefreshCoordinator({}, { refresh: vi.fn(), onSessionInvalid: vi.fn() })
    expect(coordinator.isRefreshRejected(rejectedError())).toBe(true)
    expect(coordinator.isRefreshRejected(expiredError())).toBe(false)
    expect(coordinator.isRefreshRejected(new Error('plain'))).toBe(false)
  })
})

describe('boot refresh decision (B6 session hint)', () => {
  it('attempts recovery only with a hint cookie and no current user', async () => {
    const { shouldAttemptBootRefresh } = await import('../../app/services/auth/boot-refresh')
    expect(shouldAttemptBootRefresh(true, null)).toBe(true)
    expect(shouldAttemptBootRefresh(true, undefined)).toBe(true)
    expect(shouldAttemptBootRefresh(false, null)).toBe(false)
    expect(shouldAttemptBootRefresh(true, { id: '7' })).toBe(false)
  })
})
