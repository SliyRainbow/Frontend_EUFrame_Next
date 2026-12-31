import { httpFailure } from '../fixtures/api-problem'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { ApiError, registerHttpErrorHook, registerRequestReplayer, unwrap } from '../../app/services/http'
import { createRefreshCoordinator } from '../../app/services/auth/refreshCoordinator'
import { announceSessionEnded, dispatchHttpError } from '../../app/services/httpErrorDispatch'

/** 钩子在下一个宏任务才收到通知 */
const flushErrorHooks = () => new Promise<void>(resolve => setTimeout(resolve, 0))

const cleanup: Array<() => void> = []
afterEach(() => { cleanup.splice(0).reverse().forEach(dispose => dispose()) })

function wire(refresh: () => Promise<'refreshed' | 'rejected'>) {
  const invalid = vi.fn()
  const coordinator = createRefreshCoordinator({}, { refresh, onSessionInvalid: invalid })
  cleanup.push(() => coordinator.close(), registerRequestReplayer(coordinator.withRefresh))
  const errors = vi.fn()
  cleanup.push(registerHttpErrorHook(errors))
  return { invalid, errors }
}

describe('HTTP and refresh coordinator together', () => {
  it('refreshes before retrying and performs exactly two business requests', async () => {
    let renewed = false
    const refresh = vi.fn(async () => { renewed = true; return 'refreshed' as const })
    const { errors } = wire(refresh)
    const request = vi.fn(async () => renewed
      ? { data: 'ok' }
      : Promise.reject(httpFailure(401, 'auth.access_expired')))

    await expect(unwrap(request, 'failure')).resolves.toBe('ok')
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledTimes(2)
    await flushErrorHooks()
    expect(errors).not.toHaveBeenCalled()
  })

  it('reports only the final failure if retry fails', async () => {
    const { errors } = wire(async () => 'refreshed')
    const request = vi.fn(async () => (Promise.reject(httpFailure(401, 'auth.access_expired'))))
    await expect(unwrap(request, 'failure')).rejects.toMatchObject({ code: 'auth.access_expired' })
    expect(request).toHaveBeenCalledTimes(2)
    await flushErrorHooks()
    expect(errors).toHaveBeenCalledTimes(1)
  })

  it('says an ended session expired exactly once, however many requests were waiting on the refresh', async () => {
    const feedback = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }
    const isAuthenticated = ref(true)
    const deps = {
      feedback, isAuthenticated, openAuthDialog: vi.fn(), t: (key: string) => key,
      logout: () => { isAuthenticated.value = false }
    }
    const coordinator = createRefreshCoordinator({}, {
      refresh: async () => { throw new ApiError(401, '登录状态已失效，请重新登录', 'auth.refresh_rejected') },
      onSessionInvalid: () => announceSessionEnded(deps)
    })
    cleanup.push(() => coordinator.close(), registerRequestReplayer(coordinator.withRefresh),
      registerHttpErrorHook(error => dispatchHttpError(error, deps)))
    const expired = () => Promise.reject(httpFailure(401, 'auth.access_expired'))

    // 页面同时发出的几个请求，加上切回标签页时的会话核对，都在等同一次刷新
    await Promise.allSettled([unwrap(expired, 'a'), unwrap(expired, 'b'), unwrap(expired, 'c', { silent: true })])
    await flushErrorHooks()

    expect(isAuthenticated.value).toBe(false)
    expect(feedback.warning).toHaveBeenCalledTimes(1)
    expect(feedback.warning).toHaveBeenCalledWith({ title: 'feedback.loginExpired' })
    expect(feedback.error).not.toHaveBeenCalled()
  })

  it('reports a failed refresh once to the waiting user actions, and not at all to a silent check', async () => {
    const { errors } = wire(async () => { throw new ApiError(503, 'unavailable') })
    const expired = () => Promise.reject(httpFailure(401, 'auth.access_expired'))

    const settled = await Promise.allSettled([unwrap(expired, 'a'), unwrap(expired, 'b'), unwrap(expired, 'c', { silent: true })])
    await flushErrorHooks()

    // 两个用户操作共用刷新的同一个错误：只通知一次，且没被旁边那个后台核对改成 silent
    const notified = errors.mock.calls.map(([error]) => ({ status: error.status, silent: error.silent }))
    expect(notified).toEqual([{ status: 503, silent: false }, { status: 503, silent: true }])
    expect(settled.map(result => result.status)).toEqual(['rejected', 'rejected', 'rejected'])
  })

  it('does not misreport a refresh infrastructure failure as an expired session', async () => {
    const { invalid, errors } = wire(async () => { throw new ApiError(503, 'unavailable') })
    const request = vi.fn(async () => (Promise.reject(httpFailure(401, 'auth.access_expired'))))
    await expect(unwrap(request, 'failure')).rejects.toMatchObject({ status: 503 })
    expect(request).toHaveBeenCalledTimes(1)
    expect(invalid).not.toHaveBeenCalled()
    await flushErrorHooks()
    expect(errors).toHaveBeenCalledTimes(1)
    expect(errors.mock.calls[0]?.[0]).toMatchObject({ status: 503 })
  })
})
