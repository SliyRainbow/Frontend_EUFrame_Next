import { computed, type Ref } from 'vue'
import { useAsyncData } from '#imports'
import type {
  CursorPageDTO,
  ContentFeedRequest,
  ContentFeedItem
} from '../../features/content/model/content-feed'
import { fetchContentFeed } from '../../features/content/api/content-feed'
import {
  CLIENT_TTL_MS,
  CONTENT_FEED_ASYNC_PREFIX,
  advanceGeneration,
  buildFingerprint,
  createEntry,
  createRegistry,
  deleteRuntime,
  emptySnapshot,
  getRuntime,
  getRuntimeRegistry,
  isAbortError,
  isClient,
  mergeUniqueItems,
  normalizeHydratedEntry,
  pruneClientRegistry,
  sameFingerprint,
  snapshotFromPage,
  useFeedRegistry,
  type FeedFingerprint,
  type FeedRegistryEntry
} from './content-feed-runtime'

export interface ContentFeedFetchContext {
  signal: AbortSignal
}

export type ContentFeedRequestFn = (
  params: ContentFeedRequest,
  context?: ContentFeedFetchContext
) => Promise<CursorPageDTO<ContentFeedItem>>

export interface UseContentFeedOptions extends Omit<ContentFeedRequest, 'cursor'> {
  /** 同 key 调用共享同一个 request-scoped snapshot；省略时创建仅本次调用可见的 key。 */
  cacheKey?: string
  /** 默认 true。false 时不自动请求，直到 ensureLoaded/loadInitial 被调用。 */
  immediate?: boolean
  fetchFeed?: ContentFeedRequestFn
}

export interface ContentFeedSnapshot {
  items: ContentFeedItem[]
  nextCursor: string | null
  hasMore: boolean
  loaded: boolean
}

export function useContentFeed(options: UseContentFeedOptions): ContentFeedHandle {
  const source: FeedFingerprint['source'] = options.fetchFeed ? 'custom' : 'canonical'
  const registry = useFeedRegistry()
  const runtimeRegistry = getRuntimeRegistry()
  const shared = Boolean(options.cacheKey)
  const key = options.cacheKey ?? `__local:${++runtimeRegistry.localSequence}`
  const fingerprint = buildFingerprint(options, source)
  const now = Date.now()

  if (!registry.value || typeof registry.value !== 'object' || !registry.value.entries) {
    registry.value = createRegistry()
  }

  pruneClientRegistry(registry.value, runtimeRegistry, key, now)

  const hydrated = registry.value.entries[key]
  if (!hydrated || !sameFingerprint(hydrated.fingerprint, fingerprint)) {
    if (hydrated) deleteRuntime(runtimeRegistry, key)
    registry.value.entries[key] = createEntry(fingerprint, now)
  } else {
    registry.value.entries[key] = normalizeHydratedEntry(hydrated, fingerprint, now)
  }

  const request: ContentFeedRequestFn = options.fetchFeed ?? fetchContentFeed
  const runtime = getRuntime(runtimeRegistry, key)

  function currentFingerprint(): FeedFingerprint {
    return buildFingerprint(options, source)
  }

  function ensureFingerprint(): FeedRegistryEntry {
    const nextFingerprint = currentFingerprint()
    const current = registry.value.entries[key]
    if (!current || !sameFingerprint(current.fingerprint, nextFingerprint)) {
      advanceGeneration(runtime)
      registry.value.entries[key] = createEntry(nextFingerprint)
    }
    const entry = registry.value.entries[key]!
    entry.accessedAt = Date.now()
    return entry
  }

  function buildParams(cursor?: string): ContentFeedRequest {
    const params: ContentFeedRequest = {
      sort: options.sort ?? 'latest'
    }
    if (options.type !== undefined) params.type = options.type
    if (options.size !== undefined) params.size = options.size
    if (options.category !== undefined) params.category = options.category
    if (options.apiBase !== undefined) params.apiBase = options.apiBase
    if (cursor) params.cursor = cursor
    return params
  }

  function writeSnapshot(snapshot: ContentFeedSnapshot, generation: number): boolean {
    if (runtime.generation !== generation) return false
    const entry = ensureFingerprint()
    if (runtime.generation !== generation) return false
    Object.assign(entry, snapshot, {
      invalidated: false,
      updatedAt: Date.now(),
      accessedAt: Date.now()
    })
    return true
  }

  async function fetchPage(cursor: string | undefined, signal: AbortSignal) {
    const params = buildParams(cursor)
    return options.fetchFeed?.length === 1
      ? options.fetchFeed(params)
      : request(params, { signal })
  }

  const asyncDataKey = `${CONTENT_FEED_ASYNC_PREFIX}${key}`
  let initialGeneration: number | undefined
  const asyncData = useAsyncData<ContentFeedSnapshot>(
    asyncDataKey,
    async (_nuxtApp: unknown, context: { signal: AbortSignal }) => {
      const generation = initialGeneration ?? runtime.generation
      const page = await fetchPage(undefined, context.signal)
      const snapshot = snapshotFromPage(page)
      writeSnapshot(snapshot, generation)
      return snapshot
    },
    {
      // The channel pages all provide dedicated skeleton states. On client-side route
      // changes, enter the page immediately and let the feed resolve behind its skeleton
      // instead of keeping the router pending until the API response arrives.
      lazy: true,
      immediate: options.immediate !== false,
      dedupe: 'defer',
      default: emptySnapshot,
      getCachedData: (_asyncKey: string, _nuxtApp: unknown, context: { cause: string }) => {
        if (context.cause !== 'initial') return undefined
        const entry = ensureFingerprint()
        if (!entry.loaded || entry.invalidated) return undefined
        return {
          items: entry.items,
          nextCursor: entry.nextCursor,
          hasMore: entry.hasMore,
          loaded: true
        }
      }
    }
  )

  function startInitial(clearFirst: boolean): Promise<void> {
    ensureFingerprint()
    if (runtime.initialPromise) return runtime.initialPromise

    const generation = advanceGeneration(runtime)
    const entry = ensureFingerprint()
    if (clearFirst) Object.assign(entry, emptySnapshot())
    entry.invalidated = false

    runtime.pending.value = true
    initialGeneration = generation
    const promise = asyncData.execute({ dedupe: 'cancel' }).then(() => undefined)
      .finally(() => {
        if (runtime.initialPromise === promise) runtime.initialPromise = undefined
        if (initialGeneration === generation) initialGeneration = undefined
        runtime.pending.value = false
      })
    runtime.initialPromise = promise
    return promise
  }

  async function ensureLoaded(): Promise<void> {
    const entry = ensureFingerprint()
    if (entry.loaded && !entry.invalidated) return
    if (runtime.initialPromise) return runtime.initialPromise
    return startInitial(false)
  }

  async function loadInitial(): Promise<void> {
    return startInitial(true)
  }

  async function softRefresh(refreshOptions: { preservePagination?: boolean } = {}): Promise<void> {
    ensureFingerprint()
    if (runtime.refreshPromise) return runtime.refreshPromise

    const generation = advanceGeneration(runtime)
    const controller = new AbortController()
    runtime.controllers.add(controller)
    runtime.refreshing.value = true
    let promise!: Promise<void>
    // eslint-disable-next-line prefer-const -- the promise clears its own registry slot in finally
    promise = (async () => {
      try {
        const page = await fetchPage(undefined, controller.signal)
        if (refreshOptions.preservePagination) {
          const current = ensureFingerprint()
          if (runtime.generation !== generation) return
          const firstPageIds = new Set(page.items.map(item => item.id))
          const retainedTail = current.items.filter(item => !firstPageIds.has(item.id))
          const hasDeepPages = current.items.length > page.items.length || current.nextCursor !== null
          writeSnapshot({
            items: [...page.items, ...retainedTail],
            nextCursor: hasDeepPages ? current.nextCursor : page.nextCursor,
            hasMore: hasDeepPages ? current.hasMore : page.hasMore,
            loaded: true
          }, generation)
        } else {
          writeSnapshot(snapshotFromPage(page), generation)
        }
      } catch (error) {
        if (!isAbortError(error) && runtime.generation === generation) asyncData.error.value = error as never
      } finally {
        runtime.controllers.delete(controller)
        if (runtime.refreshPromise === promise) runtime.refreshPromise = undefined
        runtime.refreshing.value = false
      }
    })()
    runtime.refreshPromise = promise
    return promise
  }

  function replaceSnapshot(snapshot: ContentFeedSnapshot): void {
    const generation = advanceGeneration(runtime)
    writeSnapshot({
      items: [...snapshot.items],
      nextCursor: snapshot.nextCursor,
      hasMore: snapshot.hasMore,
      loaded: snapshot.loaded
    }, generation)
    asyncData.error.value = undefined
  }

  function replaceItems(items: ContentFeedItem[]): void {
    const entry = ensureFingerprint()
    replaceSnapshot({
      items,
      nextCursor: entry.nextCursor,
      hasMore: entry.hasMore,
      loaded: true
    })
  }

  async function loadMore(): Promise<void> {
    const entry = ensureFingerprint()
    if (runtime.loadMorePromise) return runtime.loadMorePromise
    if (!entry.hasMore || !entry.nextCursor) return

    const cursor = entry.nextCursor
    const generation = runtime.generation
    const controller = new AbortController()
    runtime.controllers.add(controller)
    runtime.loadingMore.value = true
    let promise!: Promise<void>
    // eslint-disable-next-line prefer-const -- the promise clears its own registry slot in finally
    promise = (async () => {
      try {
        const page = await fetchPage(cursor, controller.signal)
        if (runtime.generation !== generation) return
        const current = ensureFingerprint()
        if (runtime.generation !== generation) return
        Object.assign(current, {
          items: mergeUniqueItems(current.items, page.items),
          nextCursor: page.nextCursor,
          hasMore: page.hasMore,
          loaded: true,
          invalidated: false,
          updatedAt: Date.now(),
          accessedAt: Date.now()
        })
      } catch (error) {
        if (isAbortError(error)) return
        if (runtime.generation === generation) asyncData.error.value = error as never
        throw error
      } finally {
        runtime.controllers.delete(controller)
        if (runtime.loadMorePromise === promise) runtime.loadMorePromise = undefined
        runtime.loadingMore.value = false
      }
    })()
    runtime.loadMorePromise = promise
    return promise
  }

  function invalidate(): void {
    const entry = ensureFingerprint()
    advanceGeneration(runtime)
    entry.invalidated = true
  }

  function clear(): void {
    advanceGeneration(runtime)
    registry.value.entries[key] = createEntry(currentFingerprint())
    asyncData.error.value = undefined
  }

  const entry = () => ensureFingerprint()
  const items = computed(() => entry().items)
  const nextCursor = computed(() => entry().nextCursor)
  const hasMore = computed(() => entry().hasMore)
  const loaded = computed(() => entry().loaded)
  const isStale = computed(() => {
    const current = entry()
    if (!current.loaded || current.invalidated) return true
    return shared && isClient() && Date.now() - current.updatedAt > CLIENT_TTL_MS
  })

  return {
    items,
    pending: computed(() => asyncData.pending.value || runtime.pending.value),
    error: asyncData.error as Ref<unknown>,
    nextCursor,
    hasMore,
    loaded,
    loadingMore: computed(() => runtime.loadingMore.value),
    refreshing: computed(() => runtime.refreshing.value),
    loadInitial,
    softRefresh,
    replaceItems,
    loadMore,
    ensureLoaded,
    isStale,
    invalidate,
    clear,
    replaceSnapshot
  }
}

export interface ContentFeedHandle {
  items: Readonly<Ref<ContentFeedItem[]>>
  pending: Readonly<Ref<boolean>>
  error: Ref<unknown>
  nextCursor: Readonly<Ref<string | null>>
  hasMore: Readonly<Ref<boolean>>
  loaded: Readonly<Ref<boolean>>
  loadingMore: Readonly<Ref<boolean>>
  refreshing: Readonly<Ref<boolean>>
  loadInitial: () => Promise<void>
  softRefresh: (options?: { preservePagination?: boolean }) => Promise<void>
  replaceItems: (items: ContentFeedItem[]) => void
  loadMore: () => Promise<void>
  ensureLoaded: () => Promise<void>
  isStale: Readonly<Ref<boolean>>
  invalidate: () => void
  clear: () => void
  replaceSnapshot: (snapshot: ContentFeedSnapshot) => void
}

/** 仅供测试清除当前 Nuxt app/request scope 内的 Feed 状态。 */
export function __resetContentFeedStore() {
  const registry = useFeedRegistry()
  registry.value = createRegistry()
  const runtimeRegistry = getRuntimeRegistry()
  for (const key of Object.keys(runtimeRegistry.entries)) deleteRuntime(runtimeRegistry, key)
}
