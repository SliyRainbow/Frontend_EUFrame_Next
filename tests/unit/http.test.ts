/**
 * services/http.ts 单测：unwrap 解包 + ApiError + 全局错误钩子注册器。
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, registerHttpErrorHook, registerRequestReplayer, unwrap, type ApiResult } from '../../app/services/http'

describe('unwrap', () => {
  it('returns data when result.code is 200', async () => {
    const promise: Promise<ApiResult<{ id: number }>> = Promise.resolve({
      code: 200,
      message: 'ok',
      data: { id: 7 }
    })
    await expect(unwrap(promise, 'fallback')).resolves.toEqual({ id: 7 })
  })

  it('throws ApiError carrying business code and message when code != 200', async () => {
    const promise: Promise<ApiResult<unknown>> = Promise.resolve({
      code: 401,
      message: '未登录',
      data: null
    })
    const err = await unwrap(promise, 'fallback').catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toBeInstanceOf(Error)
    expect((err as ApiError).code).toBe(401)
    expect((err as ApiError).message).toBe('未登录')
    expect((err as ApiError).response).toMatchObject({ code: 401 })
  })

  it('falls back to provided message when result.message is empty', async () => {
    const promise: Promise<ApiResult<unknown>> = Promise.resolve({
      code: 500,
      data: null
    })
    const err = await unwrap(promise, '操作失败，请稍后重试').catch((e) => e)
    expect((err as ApiError).message).toBe('操作失败，请稍后重试')
  })

  it('wraps low-level $fetch network errors into ApiError', async () => {
    // Nuxt $fetch 在 5xx / CORS / 离线时会抛 FetchError，带 statusCode
    const fetchError = Object.assign(new Error('Network down'), { statusCode: 503 })
    const err = await unwrap(Promise.reject(fetchError) as Promise<ApiResult<unknown>>, '请求失败').catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect((err as ApiError).code).toBe(503)
    expect((err as ApiError).message).toBe('Network down')
  })

  it('uses fallback message when network error has no message', async () => {
    const err = await unwrap(Promise.reject({}) as Promise<ApiResult<unknown>>, '请求失败').catch((e) => e)
    expect((err as ApiError).code).toBe(0)
    expect((err as ApiError).message).toBe('请求失败')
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

    await unwrap(Promise.resolve({ code: 401, data: null }), 'fail').catch(() => undefined)

    expect(hook).toHaveBeenCalledTimes(1)
    expect(hook.mock.calls[0]?.[0]).toBeInstanceOf(ApiError)
    expect((hook.mock.calls[0]?.[0] as ApiError).code).toBe(401)
  })

  it('fires hooks for network errors as well, not only business errors', async () => {
    const hook = vi.fn()
    register(hook)

    const fetchError = Object.assign(new Error('boom'), { statusCode: 502 })
    await unwrap(Promise.reject(fetchError) as Promise<ApiResult<unknown>>, 'fail').catch(() => undefined)

    expect(hook).toHaveBeenCalledTimes(1)
    expect((hook.mock.calls[0]?.[0] as ApiError).code).toBe(502)
  })

  it('does NOT fire hooks for successful responses', async () => {
    const hook = vi.fn()
    register(hook)
    await unwrap(Promise.resolve({ code: 200, data: 1 }), 'fail')
    expect(hook).not.toHaveBeenCalled()
  })

  it('isolates a throwing hook so other hooks still run', async () => {
    const goodHook = vi.fn()
    register(() => { throw new Error('boom') })
    register(goodHook)

    await unwrap(Promise.resolve({ code: 403, data: null }), 'fail').catch(() => undefined)
    expect(goodHook).toHaveBeenCalledTimes(1)
  })

  it('returned unregister function removes the hook', async () => {
    const hook = vi.fn()
    const off = registerHttpErrorHook(hook)
    off()

    await unwrap(Promise.resolve({ code: 401, data: null }), 'fail').catch(() => undefined)
    expect(hook).not.toHaveBeenCalled()
  })

  it('still throws to caller after notifying hooks', async () => {
    const hook = vi.fn()
    register(hook)

    const promise = unwrap(Promise.resolve({ code: 401, data: null }), 'fail')
    await expect(promise).rejects.toBeInstanceOf(ApiError)
    expect(hook).toHaveBeenCalledTimes(1)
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
    expect(new ApiError(500, 'oops').response).toBeNull()
  })
})

describe('unwrap request-factory form (B6 refresh replay)', () => {
  const cleanups: Array<() => void> = []
  afterEach(() => {
    while (cleanups.length) cleanups.pop()!()
  })

  it('replays through the registered replayer when the first call returns 40101', async () => {
    const off = registerRequestReplayer(async <T>(request: () => Promise<T>) => request())
    cleanups.push(off)

    let calls = 0
    const factory = () => {
      calls += 1
      return calls === 1
        ? Promise.resolve({ code: 40101, message: '登录状态已过期', data: null })
        : Promise.resolve({ code: 200, message: 'ok', data: 'replayed' })
    }

    await expect(unwrap(factory, 'fallback')).resolves.toBe('replayed')
    expect(calls).toBe(2)
  })

  it('does not notify error hooks when 40101 is recovered by a successful replay', async () => {
    const off = registerRequestReplayer(async <T>(request: () => Promise<T>) => request())
    cleanups.push(off)
    const hook = vi.fn()
    const offHook = registerHttpErrorHook(hook)
    cleanups.push(offHook)

    let calls = 0
    const factory = () => calls++ === 0
      ? Promise.resolve({ code: 40101, message: '登录状态已过期', data: null })
      : Promise.resolve({ code: 200, message: 'ok', data: 'ok' })

    await expect(unwrap(factory, 'fallback')).resolves.toBe('ok')
    expect(hook).not.toHaveBeenCalled()
  })

  it('surfaces 40101 without replay when no replayer is registered', async () => {
    const factory = () => Promise.resolve({ code: 40101, message: '登录状态已过期', data: null })
    const err = await unwrap(factory, 'fallback').catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect((err as ApiError).code).toBe(40101)
  })

  it('keeps legacy promise form working (no replay attempt)', async () => {
    const off = registerRequestReplayer(vi.fn())
    cleanups.push(off)
    const promise: Promise<ApiResult<unknown>> = Promise.resolve({ code: 40101, message: '过期', data: null })
    const err = await unwrap(promise, 'fallback').catch((e) => e)
    expect((err as ApiError).code).toBe(40101)
  })
})
