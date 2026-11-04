import { effectScope, ref } from 'vue'
import { useFeedRevalidation } from '../../app/composables/content/useFeedRevalidation'
import type { ContentFeedHandle } from '../../app/composables/content/useContentFeed'

function feedHandle(): ContentFeedHandle {
  return {
    items: ref([]),
    pending: ref(false),
    error: ref(null),
    nextCursor: ref(null),
    hasMore: ref(true),
    loaded: ref(true),
    updatedAt: ref(0),
    personalized: ref(false),
    loadingMore: ref(false),
    refreshing: ref(false),
    loadInitial: vi.fn(),
    softRefresh: vi.fn(async () => undefined),
    loadMore: vi.fn(),
    autoLoadExhausted: ref(false),
    continueAutoLoad: vi.fn(async () => undefined),
    ensureLoaded: vi.fn(),
    isStale: ref(false),
    invalidate: vi.fn(),
    clear: vi.fn(),
    reshuffle: vi.fn(async () => undefined)
  }
}

describe('useFeedRevalidation', () => {
  it('does not touch window or document during SSR setup', () => {
    const originalWindow = globalThis.window
    const originalDocument = globalThis.document
    Reflect.deleteProperty(globalThis, 'window')
    Reflect.deleteProperty(globalThis, 'document')
    const scope = effectScope()

    expect(() => scope.run(() => useFeedRevalidation(feedHandle()))).not.toThrow()
    scope.stop()
    Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow })
    Object.defineProperty(globalThis, 'document', { configurable: true, value: originalDocument })
  })

  it('revalidates only the active feed and preserves pagination', async () => {
    const active = ref(false)
    const feed = feedHandle()
    let current = 100_000
    const scope = effectScope()
    const api = scope.run(() => useFeedRevalidation(feed, {
      active,
      freshnessMs: 10_000,
      now: () => current
    }))!

    await api.revalidate()
    expect(feed.softRefresh).not.toHaveBeenCalled()

    active.value = true
    await api.revalidate()
    expect(feed.softRefresh).toHaveBeenCalledWith({ preservePagination: true })

    current += 1_000
    await api.revalidate()
    expect(feed.softRefresh).toHaveBeenCalledTimes(1)

    current += 10_000
    await api.revalidate()
    expect(feed.softRefresh).toHaveBeenCalledTimes(2)
    scope.stop()
  })

  it('counts freshness from when the data was fetched, not only from the last revalidation', async () => {
    const feed = feedHandle()
    let current = 100_000
    // 刚取回（SSR 首屏或首次加载）：头一次重新验证也不该再取
    const fetchedAt = ref(current - 1_000)
    const scope = effectScope()
    const api = scope.run(() => useFeedRevalidation({ ...feed, updatedAt: fetchedAt }, {
      freshnessMs: 10_000,
      now: () => current
    }))!

    await api.revalidate()
    expect(feed.softRefresh).not.toHaveBeenCalled()

    current += 9_000
    await api.revalidate()
    expect(feed.softRefresh).toHaveBeenCalledTimes(1)

    // 这次重取失败了，updatedAt 没动：紧接着再聚焦也不重试
    current += 1_000
    await api.revalidate()
    expect(feed.softRefresh).toHaveBeenCalledTimes(1)
    scope.stop()
  })
})
