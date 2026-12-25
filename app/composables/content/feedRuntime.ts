import { ref, type Ref } from 'vue'
import { useNuxtApp, useState } from '#imports'
import type {
  CursorPageDTO,
  ContentFeedRequest,
  ContentFeedItem
} from '../../features/content/model/feed'

export interface ContentFeedSnapshotData {
  items: ContentFeedItem[]
  nextCursor: string | null
  hasMore: boolean
  loaded: boolean
  /**
   * 换一换的随机种子：快照是按这个种子打乱的顺序；null 为默认顺序。
   * 缺省（undefined）表示「沿用当前的」——按页取回的快照不知道种子，写入时不该把它抹掉。
   */
  seed?: number | null
  /** 快照是不是按查看者本人的兴趣排的；缺省（undefined）同 seed，表示沿用当前的。 */
  personalized?: boolean
  batchId?: string | null
}

export interface FeedFingerprint {
  type: ContentFeedRequest['type'] | null
  sort: ContentFeedRequest['sort']
  size: number | null
  category: string | null
  apiBase: string
  source: 'canonical' | 'custom'
}

export interface FeedRegistryEntry extends ContentFeedSnapshotData {
  fingerprint: FeedFingerprint
  invalidated: boolean
  updatedAt: number
  accessedAt: number
}

export interface FeedRegistry {
  entries: Record<string, FeedRegistryEntry>
}

export interface FeedRuntimeEntry {
  generation: number
  initialPromise?: Promise<void>
  loadMorePromise?: Promise<void>
  refreshPromise?: Promise<void>
  pending: Ref<boolean>
  loadingMore: Ref<boolean>
  refreshing: Ref<boolean>
  controllers: Set<AbortController>
  /**
   * 自动加载可以累积到的条数上限。达到后哨兵停止自动翻页，等用户显式继续；
   * 每次显式继续再放宽一个窗口。放在 runtime 而不是 registry：这是本次浏览的
   * 交互状态，不该随 SSR payload 下发，也不该跨会话恢复。
   */
  autoLoadCeiling: Ref<number>
}

export interface FeedRuntimeRegistry {
  entries: Record<string, FeedRuntimeEntry>
  localSequence: number
}

const CONTENT_FEED_STATE_KEY = 'content-feed-registry'
export const CONTENT_FEED_ASYNC_PREFIX = 'content-feed:'
const runtimeRegistries = new WeakMap<object, FeedRuntimeRegistry>()
export const CLIENT_TTL_MS = 30 * 60 * 1000
const CLIENT_MAX_ENTRIES = 16
/**
 * 无限滚动自动加载的累积上限（条）。卡片会一直留在 DOM、payload 与客户端缓存里，
 * 不设上限时长时间浏览会持续抬高内存与渲染成本。达到上限后停止自动翻页，
 * 由用户显式继续——与后端 OffsetPaginationPolicy「限制交互深度、更深访问要显式动作」
 * 同一取向。内容不会丢失，只是不再自动拉取。
 */
export const AUTO_LOAD_MAX_ITEMS = 240

export function emptySnapshot(): ContentFeedSnapshotData {
  return { items: [], nextCursor: null, hasMore: true, loaded: false, seed: null, personalized: false }
}

export function createRegistry(): FeedRegistry {
  return { entries: {} }
}

export function createEntry(fingerprint: FeedFingerprint, now = Date.now()): FeedRegistryEntry {
  return {
    ...emptySnapshot(),
    fingerprint,
    invalidated: false,
    updatedAt: 0,
    accessedAt: now
  }
}

export function isClient(): boolean {
  return typeof window !== 'undefined'
}

export function buildFingerprint(
  options: Pick<ContentFeedRequest, 'type' | 'sort' | 'size' | 'category' | 'apiBase'>,
  source: FeedFingerprint['source']
): FeedFingerprint {
  return {
    type: options.type ?? null,
    sort: options.sort ?? 'latest',
    size: options.size ?? null,
    category: options.category ?? null,
    apiBase: options.apiBase ?? '',
    source
  }
}

export function sameFingerprint(left: FeedFingerprint | undefined, right: FeedFingerprint): boolean {
  if (!left) return false
  return left.type === right.type
    && left.sort === right.sort
    && left.size === right.size
    && left.category === right.category
    && left.apiBase === right.apiBase
    && left.source === right.source
}

export function useFeedRegistry(): Ref<FeedRegistry> {
  return useState<FeedRegistry>(CONTENT_FEED_STATE_KEY, createRegistry)
}

export function getRuntimeRegistry(): FeedRuntimeRegistry {
  const nuxtApp = useNuxtApp()
  let registry = runtimeRegistries.get(nuxtApp)
  if (!registry) {
    registry = { entries: {}, localSequence: 0 }
    runtimeRegistries.set(nuxtApp, registry)
  }
  return registry
}

export function getRuntime(runtimeRegistry: FeedRuntimeRegistry, key: string): FeedRuntimeEntry {
  return runtimeRegistry.entries[key]
    ?? (runtimeRegistry.entries[key] = {
      generation: 0,
      pending: ref(false),
      loadingMore: ref(false),
      refreshing: ref(false),
      controllers: new Set(),
      autoLoadCeiling: ref(AUTO_LOAD_MAX_ITEMS)
    })
}

export function abortRuntime(runtime: FeedRuntimeEntry) {
  for (const controller of runtime.controllers) controller.abort()
  runtime.controllers.clear()
  runtime.initialPromise = undefined
  runtime.loadMorePromise = undefined
  runtime.refreshPromise = undefined
  runtime.pending.value = false
  runtime.loadingMore.value = false
  runtime.refreshing.value = false
}

export function advanceGeneration(runtime: FeedRuntimeEntry): number {
  runtime.generation += 1
  abortRuntime(runtime)
  return runtime.generation
}

export function deleteRuntime(runtimeRegistry: FeedRuntimeRegistry, key: string) {
  const runtime = runtimeRegistry.entries[key]
  if (runtime) abortRuntime(runtime)
  delete runtimeRegistry.entries[key]
}

/**
 * 查看者变了（登录、登出、换账号）：作废全部列表。
 *
 * 列表内容随查看者而变——ADULT 访问权限、个性化推荐。沿用上一个人的缓存，
 * 轻则看漏，重则把受分级限制的作品、别人的推荐留给下一个坐到这台电脑前的人。
 * 作废后 getCachedData 不再返回旧数据，下一次 ensureLoaded 重取；在途请求随代次推进一并作废。
 */
export function invalidateAllFeeds(registry: FeedRegistry, runtimeRegistry: FeedRuntimeRegistry, accepts: (key: string) => boolean = () => true) {
  for (const [key, entry] of Object.entries(registry.entries)) {
    if (!accepts(key)) continue
    entry.invalidated = true
    const runtime = runtimeRegistry.entries[key]
    if (runtime) advanceGeneration(runtime)
  }
}

export function pruneClientRegistry(
  registry: FeedRegistry,
  runtimeRegistry: FeedRuntimeRegistry,
  activeKey: string,
  now: number
) {
  if (!isClient()) return

  for (const [key, entry] of Object.entries(registry.entries)) {
    if (key !== activeKey && now - entry.accessedAt > CLIENT_TTL_MS) {
      delete registry.entries[key]
      deleteRuntime(runtimeRegistry, key)
    }
  }

  const keys = Object.keys(registry.entries)
  if (keys.length <= CLIENT_MAX_ENTRIES) return

  const evictable = keys
    .filter(key => key !== activeKey)
    .sort((left, right) => registry.entries[left]!.accessedAt - registry.entries[right]!.accessedAt)

  while (Object.keys(registry.entries).length > CLIENT_MAX_ENTRIES && evictable.length) {
    const key = evictable.shift()!
    delete registry.entries[key]
    deleteRuntime(runtimeRegistry, key)
  }
}

export function normalizeHydratedEntry(
  value: FeedRegistryEntry,
  fingerprint: FeedFingerprint,
  now: number
): FeedRegistryEntry {
  return {
    items: Array.isArray(value.items) ? value.items : [],
    nextCursor: typeof value.nextCursor === 'string' ? value.nextCursor : null,
    hasMore: typeof value.hasMore === 'boolean' ? value.hasMore : true,
    loaded: value.loaded === true,
    seed: typeof value.seed === 'number' && Number.isSafeInteger(value.seed) ? value.seed : null,
    personalized: value.personalized === true,
    ...(value.batchId !== undefined ? { batchId: value.batchId } : {}),
    fingerprint,
    invalidated: value.invalidated === true,
    // SSR 下发的时刻按服务器时钟记；客户端时钟慢的话它会落在「未来」，
    // 按它算新鲜度就会一直不刷新，所以最多记到现在
    updatedAt: Number.isFinite(value.updatedAt) ? Math.min(value.updatedAt, now) : 0,
    accessedAt: now
  }
}

export function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('name' in error)) return false
  return (error as { name?: string }).name === 'AbortError'
}

export function mergeUniqueItems(current: ContentFeedItem[], incoming: ContentFeedItem[]): ContentFeedItem[] {
  const seen = new Set(current.map(item => item.id))
  const unique = incoming.filter((item) => {
    if (seen.has(item.id)) return false
    seen.add(item.id)
    return true
  })
  return [...current, ...unique]
}

export function snapshotFromPage(page: CursorPageDTO<ContentFeedItem>): ContentFeedSnapshotData {
  const snapshot: ContentFeedSnapshotData = {
    items: page.items,
    nextCursor: page.nextCursor,
    hasMore: page.hasMore,
    loaded: true
  }
  // 服务端指定了种子（推荐会话）才记；没这个字段的接口不能把快照里已有的种子抹掉
  if (page.seed !== undefined) snapshot.seed = page.seed
  if (page.personalized !== undefined) snapshot.personalized = page.personalized
  if (page.batchId !== undefined) snapshot.batchId = page.batchId
  return snapshot
}
