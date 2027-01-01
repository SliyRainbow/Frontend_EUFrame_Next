/**
 * 验证 useMerchantPaginatedList 的分页边界、过期请求取消、ApiError.silent 静默与会话身份重置行为。
 */
import { effectScope, nextTick } from 'vue'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'
import {
  useMerchantPaginatedList,
  type MerchantPage
} from '../../../app/composables/commerce/useMerchantPaginatedList'
import { ApiError } from '../../../app/services/http'

interface DemoItem {
  id: string
  label: string
}

type DemoFilter = 'ALL' | 'OPEN' | 'CLOSED'

function makePage(
  content: DemoItem[],
  overrides: Partial<MerchantPage<DemoItem>> = {}
): MerchantPage<DemoItem> {
  return {
    content,
    totalElements: content.length,
    totalPages: content.length > 0 ? 2 : 0,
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

describe('useMerchantPaginatedList', () => {
  afterEach(() => {
    useAuthSession().invalidateSession()
  })

  it('starts unloaded, loads pages, and resets to page 1 when switching filters', async () => {
    const seen: Array<{ filter: DemoFilter, page: number, size: number }> = []
    const scope = effectScope()
    const list = scope.run(() => useMerchantPaginatedList<DemoItem, DemoFilter>({
      initialFilter: 'ALL',
      pageSize: 15,
      load: async (params) => {
        seen.push(params)
        return makePage([{ id: `${params.filter}-${params.page}`, label: 'item' }], {
          totalPages: 3,
          totalElements: 40
        })
      }
    }))!

    try {
      expect(list.items.value).toEqual([])
      expect(list.filter.value).toBe('ALL')
      expect(list.page.value).toBe(1)
      expect(list.loaded.value).toBe(false)
      expect(list.pending.value).toBe(false)
      expect(list.failed.value).toBe(false)

      await list.refresh()
      expect(list.items.value).toEqual([{ id: 'ALL-1', label: 'item' }])
      expect(list.totalPages.value).toBe(3)
      expect(list.totalElements.value).toBe(40)
      expect(list.loaded.value).toBe(true)
      expect(list.pending.value).toBe(false)

      await list.goToPage(2)
      expect(list.page.value).toBe(2)

      await list.setFilter('OPEN')
      expect(list.filter.value).toBe('OPEN')
      expect(list.page.value).toBe(1)
      expect(seen).toEqual([
        { filter: 'ALL', page: 1, size: 15 },
        { filter: 'ALL', page: 2, size: 15 },
        { filter: 'OPEN', page: 1, size: 15 }
      ])
    } finally {
      scope.stop()
    }
  })

  it('enforces pagination lower and upper bounds by default and supports unclamped mode', async () => {
    const scope = effectScope()
    const clampedLoader = vi.fn(async ({ page }: { filter: DemoFilter, page: number, size: number }) =>
      makePage([{ id: `p${page}`, label: 'row' }], { totalPages: 2, totalElements: 25 }))
    const clamped = scope.run(() => useMerchantPaginatedList<DemoItem, DemoFilter>({
      initialFilter: 'ALL',
      pageSize: 20,
      load: clampedLoader
    }))!

    const unclampedLoader = vi.fn(async ({ page }: { filter: DemoFilter, page: number, size: number }) =>
      makePage([{ id: `u${page}`, label: 'row' }], { totalPages: 1, totalElements: 5 }))
    const unclamped = scope.run(() => useMerchantPaginatedList<DemoItem, DemoFilter>({
      initialFilter: 'ALL',
      pageSize: 20,
      clampToTotalPages: false,
      load: unclampedLoader
    }))!

    try {
      // Before first load totalPages is 0, so navigating to page 2 is allowed.
      await clamped.goToPage(2)
      expect(clamped.page.value).toBe(2)
      expect(clampedLoader).toHaveBeenCalledTimes(1)

      // Once totalPages is known (2), pages < 1 and > 2 are ignored.
      await clamped.goToPage(0)
      await clamped.goToPage(-3)
      await clamped.goToPage(3)
      expect(clampedLoader).toHaveBeenCalledTimes(1)
      expect(clamped.page.value).toBe(2)

      // Unclamped mode still rejects < 1, but allows navigating beyond totalPages.
      await unclamped.refresh()
      await unclamped.goToPage(0)
      await unclamped.goToPage(3)
      expect(unclampedLoader).toHaveBeenCalledTimes(2)
      expect(unclamped.page.value).toBe(3)
    } finally {
      scope.stop()
    }
  })

  it('aborts superseded requests and ignores late resolutions while keeping pending true', async () => {
    const first = deferred<MerchantPage<DemoItem>>()
    const second = deferred<MerchantPage<DemoItem>>()
    const signals: AbortSignal[] = []
    const scope = effectScope()
    const list = scope.run(() => useMerchantPaginatedList<DemoItem, DemoFilter>({
      initialFilter: 'ALL',
      pageSize: 20,
      load: ({ filter }, signal) => {
        signals.push(signal)
        return filter === 'OPEN' ? second.promise : first.promise
      }
    }))!

    try {
      const p1 = list.refresh()
      expect(list.pending.value).toBe(true)
      expect(signals[0]?.aborted).toBe(false)

      const p2 = list.setFilter('OPEN')
      expect(signals[0]?.aborted).toBe(true)
      expect(signals[1]?.aborted).toBe(false)
      expect(list.pending.value).toBe(true)

      // Superseded response settles late; must not commit or clear pending.
      first.resolve(makePage([{ id: 'stale', label: 'old' }], { totalPages: 5, totalElements: 99 }))
      await p1
      expect(list.items.value).toEqual([])
      expect(list.pending.value).toBe(true)
      expect(list.loaded.value).toBe(false)

      second.resolve(makePage([{ id: 'fresh', label: 'new' }], { totalPages: 1, totalElements: 1 }))
      await p2
      expect(list.items.value).toEqual([{ id: 'fresh', label: 'new' }])
      expect(list.totalPages.value).toBe(1)
      expect(list.totalElements.value).toBe(1)
      expect(list.pending.value).toBe(false)
      expect(list.loaded.value).toBe(true)
    } finally {
      scope.stop()
    }
  })

  it('marks ApiError.silent on superseded failures while surfacing current request failures', async () => {
    const first = deferred<MerchantPage<DemoItem>>()
    const second = deferred<MerchantPage<DemoItem>>()
    let call = 0
    const scope = effectScope()
    const list = scope.run(() => useMerchantPaginatedList<DemoItem, DemoFilter>({
      initialFilter: 'ALL',
      pageSize: 20,
      load: () => {
        call += 1
        if (call === 1) return first.promise
        if (call === 2) return second.promise
        return Promise.resolve(makePage([{ id: 'recovered', label: 'ok' }]))
      }
    }))!

    try {
      const p1 = list.refresh()
      const p2 = list.refresh()

      const staleError = new ApiError(500, 'stale failure')
      first.reject(staleError)
      await p1
      expect(staleError.silent).toBe(true)
      expect(list.failed.value).toBe(false)
      expect(list.pending.value).toBe(true)

      const currentError = new ApiError(503, 'service unavailable')
      second.reject(currentError)
      await p2
      expect(currentError.silent).toBe(false)
      expect(list.failed.value).toBe(true)
      expect(list.loaded.value).toBe(false)
      expect(list.pending.value).toBe(false)

      // Retry clears failed and loads items.
      await list.refresh()
      expect(list.failed.value).toBe(false)
      expect(list.loaded.value).toBe(true)
      expect(list.items.value).toEqual([{ id: 'recovered', label: 'ok' }])
    } finally {
      scope.stop()
    }
  })

  it('resets state synchronously on identity change, invokes onIdentityReset, and refreshes on authenticated session change', async () => {
    const onIdentityReset = vi.fn()
    const loader = vi.fn(async () => makePage([{ id: '1', label: 'private' }], { totalPages: 2, totalElements: 10 }))
    const scope = effectScope()
    const list = scope.run(() => useMerchantPaginatedList<DemoItem, DemoFilter>({
      initialFilter: 'ALL',
      pageSize: 20,
      load: loader,
      onIdentityReset
    }))!

    try {
      await list.refresh()
      expect(list.items.value).toHaveLength(1)
      expect(list.loaded.value).toBe(true)

      const writeReq = list.writes.begin()
      expect(writeReq.current()).toBe(true)

      // Invalidate session (signed out): clears synchronously, invokes callback, does not auto-refresh.
      useAuthSession().invalidateSession()
      expect(list.items.value).toEqual([])
      expect(list.totalPages.value).toBe(0)
      expect(list.totalElements.value).toBe(0)
      expect(list.pending.value).toBe(false)
      expect(list.loaded.value).toBe(false)
      expect(list.failed.value).toBe(false)
      expect(onIdentityReset).toHaveBeenCalledTimes(1)
      expect(writeReq.current()).toBe(false)

      await nextTick()
      expect(loader).toHaveBeenCalledTimes(1)

      // Simulate authenticated account switch: identity resets and sessionKey watcher triggers refresh.
      const session = useAuthSession()
      session.currentUser.value = {
        id: '99',
        username: 'merchant',
        displayName: 'Merchant',
        avatarUrl: null,
        role: 'USER'
      }
      await nextTick()
      await Promise.resolve()
      expect(onIdentityReset).toHaveBeenCalledTimes(2)
      expect(loader).toHaveBeenCalledTimes(2)
      expect(list.items.value).toEqual([{ id: '1', label: 'private' }])
    } finally {
      scope.stop()
    }
  })

  it('aborts in-flight requests on scope dispose and skips refresh after disposal', async () => {
    const req = deferred<MerchantPage<DemoItem>>()
    let capturedSignal: AbortSignal | undefined
    const loader = vi.fn((_params: { filter: DemoFilter, page: number, size: number }, signal: AbortSignal) => {
      capturedSignal = signal
      return req.promise
    })

    const scope = effectScope()
    const list = scope.run(() => useMerchantPaginatedList<DemoItem, DemoFilter>({
      initialFilter: 'ALL',
      pageSize: 20,
      load: loader
    }))!

    const inFlight = list.refresh()
    scope.stop()
    expect(capturedSignal?.aborted).toBe(true)

    req.resolve(makePage([{ id: 'late', label: 'ignored' }]))
    await inFlight
    expect(list.items.value).toEqual([])

    await list.refresh()
    expect(loader).toHaveBeenCalledTimes(1)
  })
})
