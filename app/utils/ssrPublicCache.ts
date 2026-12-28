/**
 * 服务端公开数据短时 TTL 内存缓存（带单飞 promise 去重）。
 *
 * 仅用于无用户态、可跨 SSR 请求安全共享的公开配置（如站点公开设置、启用内容分类目录）：
 *   - 绝不缓存用户态数据、鉴权会话或 Cookie 相关结果；
 *   - 默认 30 秒 TTL，与 `server/utils/publicSiteSettings.ts` 保持一致；
 *   - 失败响应与兜底默认值绝不入缓存，下一次请求直接重试上游；
 *   - 读写均通过 `structuredClone` 返回独立副本，避免单次请求的规范化或就地修改污染共享快照。
 */

export const DEFAULT_SSR_PUBLIC_CACHE_TTL_MS = 30_000

const DEFAULT_API_BASE_KEY = '__default__'

interface CacheEntry {
  value: unknown
  expiresAt: number
}

export interface ServerPublicTtlCacheOptions {
  ttlMs?: number
  now?: () => number
}

export interface ServerPublicTtlLoadOptions {
  ttlMs?: number
  bypassCache?: boolean
}

export interface ServerPublicTtlCache {
  getOrLoad<T>(key: string, loader: () => Promise<T>, options?: ServerPublicTtlLoadOptions): Promise<T>
  delete(key: string): void
  clear(): void
}

/** 归一化 `apiBase` 为稳定的缓存键片段，避免尾部斜杠或空白导致键分裂。 */
export function normalizeApiBaseKey(apiBase?: string): string {
  const trimmed = typeof apiBase === 'string' ? apiBase.trim().replace(/\/+$/, '') : ''
  return trimmed || DEFAULT_API_BASE_KEY
}

function cloneSnapshot<T>(value: T): T {
  return structuredClone(value)
}

export function createServerPublicTtlCache(options: ServerPublicTtlCacheOptions = {}): ServerPublicTtlCache {
  const defaultTtlMs = options.ttlMs ?? DEFAULT_SSR_PUBLIC_CACHE_TTL_MS
  const now = options.now ?? (() => Date.now())
  const entries = new Map<string, CacheEntry>()
  const pending = new Map<string, Promise<unknown>>()
  const generations = new Map<string, number>()

  function bumpGeneration(key: string): number {
    const next = (generations.get(key) ?? 0) + 1
    generations.set(key, next)
    return next
  }

  async function getOrLoad<T>(
    key: string,
    loader: () => Promise<T>,
    loadOptions: ServerPublicTtlLoadOptions = {}
  ): Promise<T> {
    const ttlMs = loadOptions.ttlMs ?? defaultTtlMs
    const bypassCache = loadOptions.bypassCache === true

    if (bypassCache) {
      entries.delete(key)
      bumpGeneration(key)
    } else {
      const cached = entries.get(key)
      if (cached) {
        if (cached.expiresAt > now()) {
          return cloneSnapshot(cached.value as T)
        }
        entries.delete(key)
      }

      const existing = pending.get(key)
      if (existing) {
        const resolved = await existing
        return cloneSnapshot(resolved as T)
      }
    }

    const generation = generations.get(key) ?? 0
    const request = loader().then((value) => {
      const snapshot = cloneSnapshot(value)
      if ((generations.get(key) ?? 0) === generation && ttlMs > 0) {
        entries.set(key, {
          value: snapshot,
          expiresAt: now() + ttlMs
        })
      }
      return snapshot
    }).finally(() => {
      if (pending.get(key) === request) {
        pending.delete(key)
      }
    })

    pending.set(key, request)
    const snapshot = await request
    return cloneSnapshot(snapshot)
  }

  function remove(key: string) {
    entries.delete(key)
    pending.delete(key)
    bumpGeneration(key)
  }

  function clear() {
    for (const key of new Set([...entries.keys(), ...pending.keys()])) {
      bumpGeneration(key)
    }
    entries.clear()
    pending.clear()
  }

  return {
    getOrLoad,
    delete: remove,
    clear
  }
}

export const ssrPublicCache = createServerPublicTtlCache()

let ssrCacheRuntimeTestOverride = false

/**
 * 仅在服务端 SSR 运行时启用跨请求缓存；浏览器端恒为 false。
 * 单元测试中可通过 `setSsrCacheRuntimeForTests(true)` 显式模拟 SSR 分支。
 */
export function isSsrCacheRuntime(): boolean {
  if (import.meta.server) return true
  return Boolean(import.meta.env?.VITEST && ssrCacheRuntimeTestOverride)
}

export function setSsrCacheRuntimeForTests(enabled: boolean): void {
  if (!import.meta.env?.VITEST) return
  ssrCacheRuntimeTestOverride = enabled
}

export function resetSsrPublicCache(): void {
  ssrPublicCache.clear()
}
