/**
 * 验证 useAdminPaginatedList 的正常分页、过期/取消请求抑制、尾页空页回退重试与错误处理行为。
 */
import { effectScope, ref } from 'vue'
import { useAdminPaginatedList, type PaginatedResponse } from '../../../app/composables/admin/useAdminPaginatedList'

interface DemoRow {
  id: string
  name: string
}

function makePage(
  content: DemoRow[],
  overrides: Partial<PaginatedResponse<DemoRow>> = {}
): PaginatedResponse<DemoRow> {
  return {
    content,
    totalElements: content.length,
    totalPages: content.length > 0 ? 1 : 0,
    number: 0,
    size: 20,
    ...overrides
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('useAdminPaginatedList', () => {
  it('loads paginated data, supports page navigation, reload, reset, and resetAndLoad', async () => {
    const onLoaded = vi.fn<(result: PaginatedResponse<DemoRow>, resolvedPage: number) => void>()
    const fetcher = vi.fn<(targetPage: number, signal: AbortSignal) => Promise<PaginatedResponse<DemoRow>>>()
      .mockResolvedValueOnce(makePage([{ id: '1', name: 'first' }], { totalElements: 25, totalPages: 2, number: 0 }))
      .mockResolvedValueOnce(makePage([{ id: '2', name: 'second' }], { totalElements: 25, totalPages: 2, number: 1 }))
      .mockResolvedValueOnce(makePage([{ id: '2b', name: 'reloaded' }], { totalElements: 25, totalPages: 2, number: 1 }))
      .mockResolvedValueOnce(makePage([{ id: '1b', name: 'reset-first' }], { totalElements: 10, totalPages: 1, number: 0 }))

    const scope = effectScope()
    const list = scope.run(() => useAdminPaginatedList({ fetcher, onLoaded }))!

    await list.load(1)
    expect(list.rows.value).toEqual([{ id: '1', name: 'first' }])
    expect(list.page.value).toBe(1)
    expect(list.totalPages.value).toBe(2)
    expect(list.totalElements.value).toBe(25)
    expect(list.pending.value).toBe(false)
    expect(list.loadFailed.value).toBe(false)
    expect(onLoaded).toHaveBeenLastCalledWith(expect.objectContaining({ totalElements: 25 }), 1)

    await list.load(2)
    expect(list.rows.value).toEqual([{ id: '2', name: 'second' }])
    expect(list.page.value).toBe(2)

    await list.reload()
    expect(fetcher).toHaveBeenNthCalledWith(3, 2, expect.any(AbortSignal))
    expect(list.rows.value).toEqual([{ id: '2b', name: 'reloaded' }])

    list.reset()
    expect(list.rows.value).toEqual([])
    expect(list.page.value).toBe(1)
    expect(list.totalPages.value).toBe(0)
    expect(list.totalElements.value).toBe(0)
    expect(list.pending.value).toBe(false)
    expect(list.loadFailed.value).toBe(false)

    await list.resetAndLoad()
    expect(fetcher).toHaveBeenNthCalledWith(4, 1, expect.any(AbortSignal))
    expect(list.rows.value).toEqual([{ id: '1b', name: 'reset-first' }])
    expect(list.page.value).toBe(1)
    expect(list.totalElements.value).toBe(10)

    scope.stop()
  })

  it('supports custom resolvePage for 0-indexed backend responses', async () => {
    const fetcher = vi.fn<(targetPage: number, signal: AbortSignal) => Promise<PaginatedResponse<DemoRow> & { number: number }>>()
      .mockResolvedValue({
        content: [{ id: '3', name: 'third' }],
        totalElements: 40,
        totalPages: 2,
        number: 1,
        size: 20
      })

    const scope = effectScope()
    const list = scope.run(() => useAdminPaginatedList({
      fetcher,
      resolvePage: result => result.number + 1
    }))!

    await list.load(2)
    expect(list.page.value).toBe(2)
    expect(list.rows.value).toEqual([{ id: '3', name: 'third' }])
    scope.stop()
  })

  it('skips fetching when enabled evaluates to false', async () => {
    const enabled = ref(false)
    const fetcher = vi.fn<(targetPage: number, signal: AbortSignal) => Promise<PaginatedResponse<DemoRow>>>()
      .mockResolvedValue(makePage([{ id: '1', name: 'ok' }]))

    const scope = effectScope()
    const list = scope.run(() => useAdminPaginatedList({ fetcher, enabled }))!

    await list.load(1)
    expect(fetcher).not.toHaveBeenCalled()
    expect(list.pending.value).toBe(false)

    enabled.value = true
    await list.load(1)
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(list.rows.value).toEqual([{ id: '1', name: 'ok' }])
    scope.stop()
  })

  it('aborts superseded requests and ignores their late resolutions or errors without clearing pending', async () => {
    const first = deferred<PaginatedResponse<DemoRow>>()
    const second = deferred<PaginatedResponse<DemoRow>>()
    const signals: AbortSignal[] = []
    const onError = vi.fn<(error: unknown) => void>()

    const fetcher = vi.fn<(targetPage: number, signal: AbortSignal) => Promise<PaginatedResponse<DemoRow>>>()
      .mockImplementationOnce((_page, signal) => {
        signals.push(signal)
        return first.promise
      })
      .mockImplementationOnce((_page, signal) => {
        signals.push(signal)
        return second.promise
      })

    const scope = effectScope()
    const list = scope.run(() => useAdminPaginatedList({ fetcher, onError }))!

    const p1 = list.load(1)
    expect(list.pending.value).toBe(true)
    expect(signals[0]?.aborted).toBe(false)

    const p2 = list.load(2)
    expect(signals[0]?.aborted).toBe(true)
    expect(signals[1]?.aborted).toBe(false)
    expect(list.pending.value).toBe(true)

    // Superseded request rejects late — must not set loadFailed, invoke onError, or clear pending.
    first.reject(new Error('aborted stale request'))
    await p1
    expect(list.pending.value).toBe(true)
    expect(list.loadFailed.value).toBe(false)
    expect(onError).not.toHaveBeenCalled()

    // Latest request succeeds.
    second.resolve(makePage([{ id: '2', name: 'fresh' }], { totalElements: 30, totalPages: 2, number: 1 }))
    await p2
    expect(list.pending.value).toBe(false)
    expect(list.rows.value).toEqual([{ id: '2', name: 'fresh' }])
    expect(list.page.value).toBe(2)

    scope.stop()
  })

  it('aborts in-flight requests and suppresses stale commits when identity changes', async () => {
    const identity = ref('filter:A')
    const req = deferred<PaginatedResponse<DemoRow>>()
    let capturedSignal: AbortSignal | undefined
    const onLoaded = vi.fn<(result: PaginatedResponse<DemoRow>, resolvedPage: number) => void>()

    const fetcher = vi.fn<(targetPage: number, signal: AbortSignal) => Promise<PaginatedResponse<DemoRow>>>()
      .mockImplementation((_page, signal) => {
        capturedSignal = signal
        return req.promise
      })

    const scope = effectScope()
    const list = scope.run(() => useAdminPaginatedList({ fetcher, identity, onLoaded }))!

    const loadPromise = list.load(1)
    expect(list.pending.value).toBe(true)

    identity.value = 'filter:B'
    expect(capturedSignal?.aborted).toBe(true)
    expect(list.pending.value).toBe(false)

    req.resolve(makePage([{ id: 'stale', name: 'stale' }]))
    await loadPromise

    expect(list.rows.value).toEqual([])
    expect(onLoaded).not.toHaveBeenCalled()
    scope.stop()
  })

  it('clamps and retries when an empty page beyond totalPages is returned', async () => {
    const fetcher = vi.fn<(targetPage: number, signal: AbortSignal) => Promise<PaginatedResponse<DemoRow>>>()
      .mockResolvedValueOnce(makePage([], { totalElements: 40, totalPages: 2, number: 2 }))
      .mockResolvedValueOnce(makePage([{ id: 'p2', name: 'clamped-row' }], { totalElements: 40, totalPages: 2, number: 1 }))

    const scope = effectScope()
    const list = scope.run(() => useAdminPaginatedList({ fetcher }))!

    await list.load(3)
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(fetcher).toHaveBeenNthCalledWith(1, 3, expect.any(AbortSignal))
    expect(fetcher).toHaveBeenNthCalledWith(2, 2, expect.any(AbortSignal))
    expect(list.page.value).toBe(2)
    expect(list.rows.value).toEqual([{ id: 'p2', name: 'clamped-row' }])
    expect(list.totalPages.value).toBe(2)
    expect(list.totalElements.value).toBe(40)
    expect(list.pending.value).toBe(false)

    scope.stop()
  })

  it('does not clamp-retry when totalPages is 0 or target is within totalPages', async () => {
    const fetcher = vi.fn<(targetPage: number, signal: AbortSignal) => Promise<PaginatedResponse<DemoRow>>>()
      .mockResolvedValueOnce(makePage([], { totalElements: 0, totalPages: 0, number: 0 }))
      .mockResolvedValueOnce(makePage([], { totalElements: 20, totalPages: 2, number: 1 }))

    const scope = effectScope()
    const list = scope.run(() => useAdminPaginatedList({ fetcher }))!

    await list.load(1)
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(list.rows.value).toEqual([])
    expect(list.page.value).toBe(1)

    await list.load(2)
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(list.page.value).toBe(2)

    scope.stop()
  })

  it('suppresses stale results if invalidated during empty-page clamp retry', async () => {
    const identity = ref('session:1')
    const retryDeferred = deferred<PaginatedResponse<DemoRow>>()
    const fetcher = vi.fn<(targetPage: number, signal: AbortSignal) => Promise<PaginatedResponse<DemoRow>>>()
      .mockResolvedValueOnce(makePage([], { totalElements: 20, totalPages: 1, number: 1 }))
      .mockImplementationOnce(() => retryDeferred.promise)

    const scope = effectScope()
    const list = scope.run(() => useAdminPaginatedList({ fetcher, identity }))!

    const loadPromise = list.load(2)
    await Promise.resolve()
    await Promise.resolve()
    expect(fetcher).toHaveBeenCalledTimes(2)

    identity.value = 'session:2'
    retryDeferred.resolve(makePage([{ id: 'late', name: 'late' }], { totalElements: 20, totalPages: 1, number: 0 }))
    await loadPromise

    expect(list.rows.value).toEqual([])
    expect(list.pending.value).toBe(false)
    scope.stop()
  })

  it('handles errors by setting loadFailed, invoking onError, preserving rows, and recovering on retry', async () => {
    const err = new Error('network down')
    const onError = vi.fn<(error: unknown) => void>()
    const fetcher = vi.fn<(targetPage: number, signal: AbortSignal) => Promise<PaginatedResponse<DemoRow>>>()
      .mockResolvedValueOnce(makePage([{ id: '1', name: 'existing' }], { totalElements: 40, totalPages: 2, number: 0 }))
      .mockRejectedValueOnce(err)
      .mockResolvedValueOnce(makePage([{ id: '2', name: 'recovered' }], { totalElements: 40, totalPages: 2, number: 1 }))

    const scope = effectScope()
    const list = scope.run(() => useAdminPaginatedList({ fetcher, onError }))!

    await list.load(1)
    expect(list.rows.value).toEqual([{ id: '1', name: 'existing' }])

    await list.load(2)
    expect(list.loadFailed.value).toBe(true)
    expect(list.pending.value).toBe(false)
    expect(list.rows.value).toEqual([{ id: '1', name: 'existing' }])
    expect(onError).toHaveBeenCalledWith(err)

    await list.load(2)
    expect(list.loadFailed.value).toBe(false)
    expect(list.rows.value).toEqual([{ id: '2', name: 'recovered' }])
    expect(list.page.value).toBe(2)

    scope.stop()
  })

  it('aborts in-flight request when the enclosing effectScope is disposed', async () => {
    const req = deferred<PaginatedResponse<DemoRow>>()
    let signalRef: AbortSignal | undefined
    const fetcher = vi.fn<(targetPage: number, signal: AbortSignal) => Promise<PaginatedResponse<DemoRow>>>()
      .mockImplementation((_page, signal) => {
        signalRef = signal
        return req.promise
      })

    const scope = effectScope()
    const list = scope.run(() => useAdminPaginatedList({ fetcher }))!

    const p = list.load(1)
    scope.stop()
    expect(signalRef?.aborted).toBe(true)

    req.resolve(makePage([{ id: 'after-dispose', name: 'ignored' }]))
    await p
    expect(list.rows.value).toEqual([])
  })
})
