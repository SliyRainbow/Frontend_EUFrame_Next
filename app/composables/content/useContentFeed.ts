import { computed, getCurrentScope, onScopeDispose, watch, type Ref } from 'vue'
import { createError, useAsyncData, useRequestFetch } from '#imports'
import { ApiError } from '../../services/http'
import { isAbortError } from '../../utils/abortError'
import { useBootRefreshPending } from '../auth/useAuthSession'
import {
  randomFeedSeed,
  type CursorPageDTO,
  type ContentFeedRequest,
  type ContentFeedItem
} from '../../features/content/model/feed'
import { fetchContentFeed, type ContentFeedFetcher } from '../../features/content/api/feed'
import {
  CLIENT_TTL_MS,
  CONTENT_FEED_ASYNC_PREFIX,
  advanceGeneration,
  buildFingerprint,
  AUTO_LOAD_MAX_ITEMS,
  createEntry,
  createRegistry,
  deleteRuntime,
  emptySnapshot,
  getRuntime,
  getRuntimeRegistry,
  invalidateAllFeeds,
  isClient,
  mergeUniqueItems,
  normalizeHydratedEntry,
  pruneClientRegistry,
  sameFingerprint,
  snapshotFromPage,
  useFeedRegistry,
  type ContentFeedSnapshotData,
  type FeedFingerprint,
  type FeedRegistryEntry
} from './feedRuntime'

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

  const requestFetch = import.meta.server ? useRequestFetch() as ContentFeedFetcher : undefined
  const request: ContentFeedRequestFn = options.fetchFeed ?? (requestFetch
    ? (params, context) => fetchContentFeed(params, context, requestFetch)
    : fetchContentFeed)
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

  /** 当前快照的种子：换一换之后的第一页重取（软刷新、失焦回来）要沿用它，否则会换回默认顺序 */
  function currentSeed(): number | null {
    return registry.value.entries[key]?.seed ?? null
  }

  function buildParams(cursor?: string, seed: number | null = null): ContentFeedRequest {
    const params: ContentFeedRequest = {
      sort: options.sort ?? 'latest'
    }
    if (options.type !== undefined) params.type = options.type
    if (options.size !== undefined) params.size = options.size
    if (options.category !== undefined) params.category = options.category
    if (options.apiBase !== undefined) params.apiBase = options.apiBase
    // 种子只在第一页带：后续页的种子由服务端写在游标里
    if (cursor) params.cursor = cursor
    else if (seed !== null) params.seed = seed
    return params
  }

  function writeSnapshot(snapshot: ContentFeedSnapshotData, generation: number): boolean {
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

  async function fetchPage(cursor: string | undefined, signal: AbortSignal, seed: number | null = currentSeed()) {
    const params = buildParams(cursor, seed)
    try {
      return await (options.fetchFeed?.length === 1
        ? options.fetchFeed(params)
        : request(params, { signal }))
    } catch (error) {
      // Feed containers present the failure inline; authentication hooks still receive it.
      if (error instanceof ApiError) error.silent = true
      throw error
    }
  }

  function toFeedAsyncError(error: unknown) {
    if (error instanceof ApiError) {
      return Object.assign(createError(error), {
        statusCode: error.status || 500,
        data: { code: error.code, problem: error.problem },
        code: error.code,
        problem: error.problem,
        silent: error.silent
      })
    }
    return createError(error instanceof Error ? error : String(error))
  }

  const bootRefreshPending = useBootRefreshPending()
  const shouldImmediateFetch = options.immediate !== false && !bootRefreshPending.value
  const asyncDataKey = `${CONTENT_FEED_ASYNC_PREFIX}${key}`
  let initialGeneration: number | undefined
  const asyncData = useAsyncData<ContentFeedSnapshotData>(
    asyncDataKey,
    async (_nuxtApp: unknown, context: { signal: AbortSignal }) => {
      const generation = initialGeneration ?? runtime.generation
      try {
        const page = await fetchPage(undefined, context.signal)
        const snapshot = snapshotFromPage(page)
        writeSnapshot(snapshot, generation)
        return snapshot
      } catch (error) {
        throw toFeedAsyncError(error)
      }
    },
    {
      // The channel pages all provide dedicated skeleton states. On client-side route
      // changes, enter the page immediately and let the feed resolve behind its skeleton
      // instead of keeping the router pending until the API response arrives.
      lazy: true,
      immediate: shouldImmediateFetch,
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
          seed: entry.seed,
          personalized: entry.personalized,
          batchId: entry.batchId,
          loaded: true
        }
      }
    }
  )

  // 当 SSR 检测到存在会话提示但访问令牌已过期时，保持骨架屏等待客户端静默续期落定后再单次拉取，消除「先出游客封面再切登录封面」闪烁。
  if (isClient() && options.immediate !== false && bootRefreshPending.value) {
    const stopBootWatch = watch(() => bootRefreshPending.value, (pending) => {
      if (pending) return
      stopBootWatch()
      queueMicrotask(() => {
        const current = ensureFingerprint()
        if (!current.loaded && !runtime.initialPromise) {
          void ensureLoaded()
        }
      })
    }, { flush: 'post' })
    if (getCurrentScope()) onScopeDispose(stopBootWatch)
  }

  function startInitial(clearFirst: boolean): Promise<void> {
    ensureFingerprint()
    if (runtime.initialPromise && initialGeneration === runtime.generation) {
      return runtime.initialPromise
    }

    const generation = advanceGeneration(runtime)
    const entry = ensureFingerprint()
    if (clearFirst) Object.assign(entry, emptySnapshot())
    entry.invalidated = false

    runtime.pending.value = true
    initialGeneration = generation
    const promise = asyncData.execute({ dedupe: 'cancel' }).then(() => undefined)
      .finally(() => {
        if (runtime.initialPromise === promise) {
          runtime.initialPromise = undefined
          runtime.pending.value = false
        }
        if (initialGeneration === generation) initialGeneration = undefined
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
    asyncData.error.value = undefined
    const controller = new AbortController()
    runtime.controllers.add(controller)
    runtime.refreshing.value = true
    let promise!: Promise<void>
    // eslint-disable-next-line prefer-const -- the promise clears its own registry slot in finally
    promise = (async () => {
      try {
        const page = await fetchPage(undefined, controller.signal)
        const previousBatch = ensureFingerprint().batchId
        const changedBatch = page.batchId !== undefined && page.batchId !== previousBatch
        if (refreshOptions.preservePagination && !changedBatch) {
          const current = ensureFingerprint()
          if (runtime.generation !== generation) return
          const firstPageIds = new Set(page.items.map(item => item.id))
          const retainedTail = current.items.filter(item => !firstPageIds.has(item.id))
          const keepCursor = current.hasMore && current.nextCursor !== null
          writeSnapshot({
            ...snapshotFromPage(page),
            items: [...page.items, ...retainedTail],
            // 已结束的列表可能出现新内容，必须采用新响应的分页状态。
            nextCursor: keepCursor ? current.nextCursor : page.nextCursor,
            hasMore: keepCursor || page.hasMore,
            loaded: true
          }, generation)
        } else {
          writeSnapshot(snapshotFromPage(page), generation)
        }
      } catch (error) {
        if (!isAbortError(error) && runtime.generation === generation) asyncData.error.value = toFeedAsyncError(error)
      } finally {
        runtime.controllers.delete(controller)
        if (runtime.refreshPromise === promise) {
          runtime.refreshPromise = undefined
          runtime.refreshing.value = false
        }
      }
    })()
    runtime.refreshPromise = promise
    return promise
  }

  /**
   * 换一换：换一个随机种子从第一页重取（只对 trending 有意义，服务端在热度前列里按种子加权打乱）。
   *
   * 种子记进快照：之后的翻页随游标接着同一个顺序，失焦回来的软刷新也按这个种子取——
   * 不会把刚换出来的一批又换回默认顺序。在途的翻页/刷新接的是旧顺序，一律作废；
   * 期间触发的软刷新（比如窗口重新获得焦点）直接等这一次，不会和它抢着写。
   */
  function reshuffle(): Promise<void> {
    const generation = advanceGeneration(runtime)
    asyncData.error.value = undefined
    const seed = randomFeedSeed()
    const controller = new AbortController()
    runtime.controllers.add(controller)
    runtime.refreshing.value = true
    let promise!: Promise<void>
    // eslint-disable-next-line prefer-const -- the promise clears its own registry slot in finally
    promise = (async () => {
      try {
        const page = await fetchPage(undefined, controller.signal, seed)
        if (writeSnapshot({ ...snapshotFromPage(page), seed }, generation)) {
          runtime.autoLoadCeiling.value = AUTO_LOAD_MAX_ITEMS
          asyncData.error.value = undefined
        }
      } catch (error) {
        // 被更新的一次换一换顶掉了：结果本来就不该写，也不算失败
        if (!isAbortError(error) && runtime.generation === generation) {
          asyncData.error.value = toFeedAsyncError(error)
        }
        if (!isAbortError(error)) throw error
      } finally {
        runtime.controllers.delete(controller)
        if (runtime.refreshPromise === promise) {
          runtime.refreshPromise = undefined
          runtime.refreshing.value = false
        }
      }
    })()
    runtime.refreshPromise = promise
    return promise
  }

  async function loadMore(): Promise<void> {
    const entry = ensureFingerprint()
    if (runtime.loadMorePromise) return runtime.loadMorePromise
    if (!entry.hasMore || !entry.nextCursor) return

    const cursor = entry.nextCursor
    const generation = runtime.generation
    asyncData.error.value = undefined
    const controller = new AbortController()
    runtime.controllers.add(controller)
    runtime.loadingMore.value = true
    let promise!: Promise<void>
    // eslint-disable-next-line prefer-const -- the promise clears its own registry slot in finally
    promise = (async () => {
      try {
        let activePage = await fetchPage(cursor, controller.signal)
        if (runtime.generation !== generation) return
        let current = ensureFingerprint()
        if (runtime.generation !== generation) return
        const rebuiltBatch = activePage.batchId !== undefined && activePage.batchId !== current.batchId
        let mergedItems = mergeUniqueItems(current.items, activePage.items)
        let continuationGuard = 0
        // 服务端因点赞、收藏、关注或不感兴趣作废旧推荐会话后，翻页会按新信号重建批次并从新批次起点返回；
        // 保留当前视口已渲染条目并按 id 去重追加（若重排首片与已浏览前缀完全重合则自动推进至未见分片），杜绝翻页时整屏卡片突变闪烁。
        while (
          rebuiltBatch
          && mergedItems.length === current.items.length
          && activePage.hasMore
          && activePage.nextCursor
          && continuationGuard < 3
        ) {
          continuationGuard += 1
          activePage = await fetchPage(activePage.nextCursor, controller.signal)
          if (runtime.generation !== generation) return
          current = ensureFingerprint()
          if (runtime.generation !== generation) return
          mergedItems = mergeUniqueItems(current.items, activePage.items)
        }
        Object.assign(current, {
          items: mergedItems,
          nextCursor: activePage.nextCursor,
          hasMore: activePage.hasMore,
          ...(activePage.seed !== undefined ? { seed: activePage.seed } : {}),
          ...(activePage.personalized !== undefined ? { personalized: activePage.personalized } : {}),
          ...(activePage.batchId !== undefined ? { batchId: activePage.batchId } : {}),
          loaded: true,
          invalidated: false,
          updatedAt: Date.now(),
          accessedAt: Date.now()
        })
      } catch (error) {
        if (isAbortError(error)) return
        if (runtime.generation === generation && error instanceof ApiError && (error.status === 400 || error.status === 410)) {
          // 游标可能在发布或排序窗口切换后失效，从第一页恢复一次，避免反复重试同一旧游标。
          await softRefresh()
          runtime.autoLoadCeiling.value = AUTO_LOAD_MAX_ITEMS
          return
        }
        if (runtime.generation === generation) asyncData.error.value = toFeedAsyncError(error)
        throw error
      } finally {
        runtime.controllers.delete(controller)
        if (runtime.loadMorePromise === promise) {
          runtime.loadMorePromise = undefined
          runtime.loadingMore.value = false
        }
      }
    })()
    runtime.loadMorePromise = promise
    return promise
  }

  /**
   * 用户显式要求继续：放宽一个自动加载窗口后立即取下一页。
   * 只有用户动作能放宽窗口，哨兵的自动触发不能——否则上限永远不会生效。
   */
  async function continueAutoLoad(): Promise<void> {
    runtime.autoLoadCeiling.value = ensureFingerprint().items.length + AUTO_LOAD_MAX_ITEMS
    await loadMore()
  }

  function invalidate(): void {
    const entry = ensureFingerprint()
    advanceGeneration(runtime)
    entry.invalidated = true
  }

  function clear(): void {
    advanceGeneration(runtime)
    registry.value.entries[key] = createEntry(currentFingerprint())
    runtime.autoLoadCeiling.value = AUTO_LOAD_MAX_ITEMS
    asyncData.error.value = undefined
  }

  const entry = () => ensureFingerprint()
  const items = computed(() => entry().items)
  const nextCursor = computed(() => entry().nextCursor)
  const hasMore = computed(() => entry().hasMore)
  // 还有下一页，但自动加载已到窗口上限：UI 改成显式「继续加载」入口
  const autoLoadExhausted = computed(() => hasMore.value && items.value.length >= runtime.autoLoadCeiling.value)
  const loaded = computed(() => entry().loaded)
  const updatedAt = computed(() => entry().updatedAt)
  const personalized = computed(() => entry().personalized === true)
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
    updatedAt,
    personalized,
    loadingMore: computed(() => runtime.loadingMore.value),
    refreshing: computed(() => runtime.refreshing.value),
    loadInitial,
    softRefresh,
    loadMore,
    autoLoadExhausted,
    continueAutoLoad,
    ensureLoaded,
    isStale,
    invalidate,
    clear,
    reshuffle
  }
}

export interface ContentFeedHandle {
  items: Readonly<Ref<ContentFeedItem[]>>
  pending: Readonly<Ref<boolean>>
  error: Ref<unknown>
  nextCursor: Readonly<Ref<string | null>>
  hasMore: Readonly<Ref<boolean>>
  loaded: Readonly<Ref<boolean>>
  /** 快照上次从服务端取回的时刻（epoch ms，含 SSR 下发的首屏）；从没取过为 0。 */
  updatedAt: Readonly<Ref<number>>
  /** 当前这一串是不是按查看者本人的兴趣排的（只有推荐接口会告知；其余频道恒为 false）。 */
  personalized: Readonly<Ref<boolean>>
  loadingMore: Readonly<Ref<boolean>>
  refreshing: Readonly<Ref<boolean>>
  loadInitial: () => Promise<void>
  softRefresh: (options?: { preservePagination?: boolean }) => Promise<void>
  /** 还有下一页但自动加载已到窗口上限；为 true 时 UI 必须提供显式继续入口。 */
  autoLoadExhausted: Readonly<Ref<boolean>>
  loadMore: () => Promise<void>
  /** 用户显式继续：放宽一个窗口并立即加载下一页。 */
  continueAutoLoad: () => Promise<void>
  ensureLoaded: () => Promise<void>
  isStale: Readonly<Ref<boolean>>
  invalidate: () => void
  clear: () => void
  /** 换一换：新种子、从第一页重取；失败时保留当前快照并把错误抛给调用方 */
  reshuffle: () => Promise<void>
}

/**
 * 查看者变了时作废全部列表（见 invalidateAllFeeds）。在 setup 阶段调用，返回的函数可以在之后任意时刻执行——
 * 注册表在这里就取好了，不依赖调用时的 Nuxt 上下文。
 */
export function useContentFeedInvalidation(accepts?: (key: string) => boolean): () => void {
  const registry = useFeedRegistry()
  const runtimeRegistry = getRuntimeRegistry()
  return () => invalidateAllFeeds(registry.value, runtimeRegistry, accepts)
}
