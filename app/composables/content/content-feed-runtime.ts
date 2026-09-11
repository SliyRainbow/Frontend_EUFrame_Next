import { ref, type Ref } from 'vue'
import { useNuxtApp, useState } from '#imports'
import type {
  CursorPageDTO,
  ContentFeedRequest,
  ContentFeedItem
} from '../../features/content/model/content-feed'

export interface ContentFeedSnapshotData {
  items: ContentFeedItem[]
  nextCursor: string | null
  hasMore: boolean
  loaded: boolean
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
}

export interface FeedRuntimeRegistry {
  entries: Record<string, FeedRuntimeEntry>
  localSequence: number
}

interface NuxtAppWithContentFeedRuntime {
  [CONTENT_FEED_RUNTIME_KEY]?: FeedRuntimeRegistry
}

const CONTENT_FEED_STATE_KEY = 'content-feed-registry'
export const CONTENT_FEED_ASYNC_PREFIX = 'content-feed:'
const CONTENT_FEED_RUNTIME_KEY = Symbol.for('euframe.content-feed.runtime')
export const CLIENT_TTL_MS = 30 * 60 * 1000
const CLIENT_MAX_ENTRIES = 16

export function emptySnapshot(): ContentFeedSnapshotData {
  return { items: [], nextCursor: null, hasMore: true, loaded: false }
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
  const nuxtApp = useNuxtApp() as unknown as NuxtAppWithContentFeedRuntime
  return nuxtApp[CONTENT_FEED_RUNTIME_KEY]
    ?? (nuxtApp[CONTENT_FEED_RUNTIME_KEY] = { entries: {}, localSequence: 0 })
}

export function getRuntime(runtimeRegistry: FeedRuntimeRegistry, key: string): FeedRuntimeEntry {
  return runtimeRegistry.entries[key]
    ?? (runtimeRegistry.entries[key] = {
      generation: 0,
      pending: ref(false),
      loadingMore: ref(false),
      refreshing: ref(false),
      controllers: new Set()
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
    fingerprint,
    invalidated: value.invalidated === true,
    updatedAt: Number.isFinite(value.updatedAt) ? value.updatedAt : 0,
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
  return {
    items: page.items,
    nextCursor: page.nextCursor,
    hasMore: page.hasMore,
    loaded: true
  }
}
