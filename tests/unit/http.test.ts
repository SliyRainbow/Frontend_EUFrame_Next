import { httpFailure } from '../fixtures/api-problem'
/**
 * services/http.ts 单测：unwrap 解包 + ApiError + 全局错误钩子注册器。
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, registerHttpErrorHook, registerRequestReplayer, requestNoContent, unwrap, type ApiData } from '../../app/services/http'
import { createRefreshCoordinator } from '../../app/services/auth/refresh-coordinator'

/** 钩子在下一个宏任务才收到通知：排在它后面的定时器回来时，该通知的都通知完了 */
const flushErrorHooks = () => new Promise<void>(resolve => setTimeout(resolve, 0))

describe('empty command responses', () => {
  it('accepts an empty response and rejects a resource envelope', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(undefined).mockResolvedValueOnce({ data: null })
    const options = { fetcher, method: 'DELETE' }
    await expect(requestNoContent('/example', options, 'failed')).resolves.toBeUndefined()
    await expect(requestNoContent('/example', options, 'failed')).rejects.toBeInstanceOf(ApiError)
    expect(fetcher.mock.calls[0]?.[1].headers['X-EUFrame-CSRF']).toBe('1')
  })
})

describe('unwrap', () => {
  it('returns data when result.code is 200', async () => {
    const promise: Promise<ApiData<{ id: number }>> = Promise.resolve({ data: { id: 7 } })
    await expect(unwrap(promise, 'fallback')).resolves.toEqual({ id: 7 })
  })

  it('throws ApiError carrying business code and message when code != 200', async () => {
    const promise: Promise<ApiData<unknown>> = Promise.reject(httpFailure(401, "api.authentication_required", '未登录'))
    const err = await unwrap(promise, 'fallback').catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toBeInstanceOf(Error)
    expect((err as ApiError).status).toBe(401)
    expect((err as ApiError).message).toBe('未登录')
    expect((err as ApiError).problem).toMatchObject({ status: 401 })
  })

  it('falls back to provided message when the problem detail is empty', async () => {
    const promise: Promise<ApiData<unknown>> = Promise.reject(httpFailure(500, "api.unavailable", ''))
    const err = await unwrap(promise, '操作失败，请稍后重试').catch((e) => e)
    expect((err as ApiError).message).toBe('操作失败，请稍后重试')
  })

  it('wraps low-level $fetch network errors into ApiError', async () => {
    // Nuxt $fetch 在 5xx / CORS / 离线时会抛 FetchError，带 statusCode
    const fetchError = Object.assign(new Error('Network down'), { statusCode: 503 })
    const err = await unwrap(Promise.reject(fetchError) as Promise<ApiData<unknown>>, '请求失败').catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect((err as ApiError).status).toBe(503)
    expect((err as ApiError).message).toBe('Network down')
  })

  it('uses fallback message when network error has no message', async () => {
    const err = await unwrap(Promise.reject({}) as Promise<ApiData<unknown>>, '请求失败').catch((e) => e)
    expect((err as ApiError).status).toBe(0)
    expect((err as ApiError).message).toBe('请求失败')
    expect((err as ApiError).silent).toBe(false)
  })

  it('marks AbortError rejections (direct or nested under ofetch cause) as silent so cancelled navigations do not toast network errors', async () => {
    const directAbort = Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' })
    const wrappedAbort = Object.assign(new Error('[GET] "/api/v1/commerce/merchant/settlements/summary": <no response>'), {
      cause: directAbort
    })

    const err1 = await unwrap(Promise.reject(directAbort) as Promise<ApiData<unknown>>, '请求失败').catch((e) => e)
    const err2 = await unwrap(Promise.reject(wrappedAbort) as Promise<ApiData<unknown>>, '请求失败').catch((e) => e)

    expect(err1).toBeInstanceOf(ApiError)
    expect((err1 as ApiError).status).toBe(0)
    expect((err1 as ApiError).silent).toBe(true)

    expect(err2).toBeInstanceOf(ApiError)
    expect((err2 as ApiError).status).toBe(0)
    expect((err2 as ApiError).silent).toBe(true)
  })
})

describe('registerHttpErrorHook', () => {
  // 每个用例都在尾部 unregister，避免相互影响（hooks 是模块级 Set）。
  const cleanups: Array<() => void> = []

  afterEach(() => {
    while (cleanups.length) cleanups.pop()!()
  })

  function register(hook: (e: ApiError) => void) {
    const off = registerHttpErrorHook(hook)
    cleanups.push(off)
    return off
  }

  it('fires registered hooks when unwrap throws', async () => {
    const hook = vi.fn()
    register(hook)

    await unwrap(Promise.reject(httpFailure(401, "api.authentication_required")), 'fail').catch(() => undefined)
    await flushErrorHooks()

    expect(hook).toHaveBeenCalledTimes(1)
    expect(hook.mock.calls[0]?.[0]).toBeInstanceOf(ApiError)
    expect((hook.mock.calls[0]?.[0] as ApiError).status).toBe(401)
  })

  it('fires hooks for network errors as well, not only business errors', async () => {
    const hook = vi.fn()
    register(hook)

    const fetchError = Object.assign(new Error('boom'), { statusCode: 502 })
    await unwrap(Promise.reject(fetchError) as Promise<ApiData<unknown>>, 'fail').catch(() => undefined)
    await flushErrorHooks()

    expect(hook).toHaveBeenCalledTimes(1)
    expect((hook.mock.calls[0]?.[0] as ApiError).status).toBe(502)
  })

  it('does NOT fire hooks for successful responses', async () => {
    const hook = vi.fn()
    register(hook)
    await unwrap(Promise.resolve({ data: 1 }), 'fail')
    await flushErrorHooks()
    expect(hook).not.toHaveBeenCalled()
  })

  it('isolates a throwing hook so other hooks still run', async () => {
    const goodHook = vi.fn()
    register(() => { throw new Error('boom') })
    register(goodHook)

    await unwrap(Promise.reject(httpFailure(403, "api.forbidden")), 'fail').catch(() => undefined)
    await flushErrorHooks()
    expect(goodHook).toHaveBeenCalledTimes(1)
  })

  it('returned unregister function removes the hook', async () => {
    const hook = vi.fn()
    const off = registerHttpErrorHook(hook)
    off()

    await unwrap(Promise.reject(httpFailure(401, "api.authentication_required")), 'fail').catch(() => undefined)
    await flushErrorHooks()
    expect(hook).not.toHaveBeenCalled()
  })

  it('hands the error to the caller first and notifies hooks afterwards', async () => {
    const hook = vi.fn()
    register(hook)

    const promise = unwrap(Promise.reject(httpFailure(401, "api.authentication_required")), 'fail')
    await expect(promise).rejects.toBeInstanceOf(ApiError)
    expect(hook).not.toHaveBeenCalled()

    await flushErrorHooks()
    expect(hook).toHaveBeenCalledTimes(1)
  })

  it('lets a caller several async layers up mark the error silent before hooks read it', async () => {
    const seen: boolean[] = []
    register(error => seen.push(error.silent))
    // 页面 → composable → service → unwrap：每一层 async 都让拒绝晚几个微任务才到调用方
    const service = async () => unwrap(() => Promise.reject(httpFailure(400, "api.invalid_request")), 'fail')
    const composable = async () => { await service() }

    await composable().catch((error) => { if (error instanceof ApiError) error.silent = true })
    await flushErrorHooks()

    expect(seen).toEqual([true])
  })

  it('a request declared silent fails silently yet still reaches the hooks', async () => {
    const seen: Array<{ status: number, silent: boolean }> = []
    register(error => seen.push({ status: error.status, silent: error.silent }))

    // 调用方什么都没补标：声明在发请求的地方
    await unwrap(() => Promise.reject(httpFailure(401, "api.authentication_required")), 'fail', { silent: true }).catch(() => undefined)
    await unwrap(Promise.reject(httpFailure(503, "api.unavailable")), 'fail', { silent: true }).catch(() => undefined)
    await flushErrorHooks()

    // 照样通知：会话失效时全局钩子还要清掉本地登录态，只是不弹提示
    expect(seen).toEqual([{ status: 401, silent: true }, { status: 503, silent: true }])
  })
})

describe('ApiError', () => {
  it('exposes name="ApiError" and is recognizable as an Error subclass', () => {
    const err = new ApiError(403, 'forbidden')
    expect(err.name).toBe('ApiError')
    expect(err instanceof ApiError).toBe(true)
    expect(err instanceof Error).toBe(true)
  })

  it('keeps response null when not provided', () => {
    expect(new ApiError(500, 'oops').problem).toBeNull()
  })
})

describe('unwrap request-factory form (B6 refresh replay)', () => {
  const cleanups: Array<() => void> = []
  afterEach(() => {
    while (cleanups.length) cleanups.pop()!()
  })

  it('replays through the registered replayer when the first call returns auth.access_expired', async () => {
    const coordinator = createRefreshCoordinator({}, { refresh: async () => 'refreshed', onSessionInvalid: vi.fn() })
    cleanups.push(() => coordinator.close())
    const off = registerRequestReplayer(coordinator.withRefresh)
    cleanups.push(off)

    let calls = 0
    const factory = () => {
      calls += 1
      return calls === 1
        ? Promise.reject(httpFailure(401, "auth.access_expired", '登录状态已过期'))
        : Promise.resolve({ data: 'replayed' })
    }

    await expect(unwrap(factory, 'fallback')).resolves.toBe('replayed')
    expect(calls).toBe(2)
  })

  it('does not notify error hooks when auth.access_expired is recovered by a successful replay', async () => {
    const coordinator = createRefreshCoordinator({}, { refresh: async () => 'refreshed', onSessionInvalid: vi.fn() })
    cleanups.push(() => coordinator.close())
    const off = registerRequestReplayer(coordinator.withRefresh)
    cleanups.push(off)
    const hook = vi.fn()
    const offHook = registerHttpErrorHook(hook)
    cleanups.push(offHook)

    let calls = 0
    const factory = () => calls++ === 0
      ? Promise.reject(httpFailure(401, "auth.access_expired", '登录状态已过期'))
      : Promise.resolve({ data: 'ok' })

    await expect(unwrap(factory, 'fallback')).resolves.toBe('ok')
    await flushErrorHooks()
    expect(hook).not.toHaveBeenCalled()
  })

  it('keeps a silent request silent when the refresh itself is what failed', async () => {
    const coordinator = createRefreshCoordinator({}, {
      refresh: async () => { throw new ApiError(503, '服务暂不可用') }, onSessionInvalid: vi.fn()
    })
    cleanups.push(() => coordinator.close())
    cleanups.push(registerRequestReplayer(coordinator.withRefresh))
    const seen: Array<{ status: number, silent: boolean }> = []
    cleanups.push(registerHttpErrorHook(error => seen.push({ status: error.status, silent: error.silent })))

    const factory = () => Promise.reject(httpFailure(401, "auth.access_expired", '登录状态已过期'))
    await expect(unwrap(factory, 'fallback', { silent: true })).rejects.toMatchObject({ status: 503 })
    await flushErrorHooks()

    expect(seen).toEqual([{ status: 503, silent: true }])
  })

  it('surfaces auth.access_expired without replay when no replayer is registered', async () => {
    const factory = () => Promise.reject(httpFailure(401, "auth.access_expired", '登录状态已过期'))
    const err = await unwrap(factory, 'fallback').catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect((err as ApiError).code).toBe('auth.access_expired')
  })

  it('keeps legacy promise form working (no replay attempt)', async () => {
    const off = registerRequestReplayer(vi.fn())
    cleanups.push(off)
    const promise: Promise<ApiData<unknown>> = Promise.reject(httpFailure(401, "auth.access_expired", '过期'))
    const err = await unwrap(promise, 'fallback').catch((e) => e)
    expect((err as ApiError).code).toBe('auth.access_expired')
  })
})
