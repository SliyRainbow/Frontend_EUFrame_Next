import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, reactive, type EffectScope } from 'vue'
import { useSiteSettings } from '../../app/composables/system/useSiteSettings'
import { useContentTaxonomyCatalog } from '../../app/composables/content/useContentTaxonomyCatalog'
import siteSettingsServerPlugin from '../../app/plugins/siteSettings.server'
import {
  DEFAULT_SSR_PUBLIC_CACHE_TTL_MS,
  createServerPublicTtlCache,
  normalizeApiBaseKey,
  resetSsrPublicCache,
  setSsrCacheRuntimeForTests
} from '../../app/utils/ssrPublicCache'
import type { ContentTaxonomyCatalog } from '../../app/features/content/api/taxonomy'

interface MockSsrApp {
  state: Record<string, unknown>
  asyncPromises: Record<string, Promise<void>>
}

const runtime = vi.hoisted(() => ({
  app: { state: {}, asyncPromises: {} } as MockSsrApp,
  apiBase: 'http://localhost:8080' as string | undefined
}))

const apiMocks = vi.hoisted(() => ({
  fetchPublicSiteSettings: vi.fn(),
  fetchContentTaxonomy: vi.fn()
}))

vi.mock('#imports', async () => {
  const { ref, toRef } = await import('vue')
  return {
    defineNuxtPlugin: <T>(plugin: T): T => plugin,
    useNuxtApp: () => runtime.app,
    useRuntimeConfig: () => ({
      public: {
        apiBase: runtime.apiBase
      }
    }),
    useState: <T>(key: string, init?: () => T) => {
      if (!(key in runtime.app.state)) runtime.app.state[key] = init?.()
      return toRef(runtime.app.state, key)
    },
    useAsyncData: <T>(
      key: string,
      fetcher: () => Promise<T>,
      options?: { default?: () => T }
    ) => {
      const targetApp = runtime.app
      const data = ref<T>(options?.default ? options.default() : (undefined as unknown as T))
      const error = ref<unknown>(undefined)
      const promise = (async () => {
        try {
          data.value = await fetcher()
        } catch (err) {
          error.value = err
        }
      })()
      targetApp.asyncPromises[key] = promise
      return { data, pending: ref(false), error }
    }
  }
})

vi.mock('../../app/features/system/api/siteSettings', () => ({
  fetchPublicSiteSettings: apiMocks.fetchPublicSiteSettings
}))

vi.mock('../../app/features/content/api/taxonomy', () => ({
  fetchContentTaxonomy: apiMocks.fetchContentTaxonomy
}))

const scopes: EffectScope[] = []

function createMockApp(): MockSsrApp {
  return {
    state: reactive({}),
    asyncPromises: {}
  }
}

function withinApp<T>(app: MockSsrApp, action: () => T): T {
  runtime.app = app
  const scope = effectScope()
  scopes.push(scope)
  return scope.run(action)!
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

function sampleTaxonomy(label = '动画'): ContentTaxonomyCatalog {
  return {
    terms: [
      {
        id: '10',
        articleType: 'VIDEO',
        key: 'anim',
        nameZh: label,
        nameEn: 'Animation',
        description: null,
        parentId: null,
        active: true,
        position: 0
      }
    ]
  }
}

describe('createServerPublicTtlCache', () => {
  it('normalizes apiBase keys across whitespace, trailing slashes, and empty values', () => {
    expect(normalizeApiBaseKey(undefined)).toBe('__default__')
    expect(normalizeApiBaseKey('')).toBe('__default__')
    expect(normalizeApiBaseKey('   ')).toBe('__default__')
    expect(normalizeApiBaseKey('https://api.example.com/')).toBe('https://api.example.com')
    expect(normalizeApiBaseKey(' https://api.example.com/// ')).toBe('https://api.example.com')
    expect(normalizeApiBaseKey('https://api-b.example.com')).not.toBe(normalizeApiBaseKey('https://api-a.example.com'))
  })

  it('serves cached values within the 30-second TTL and refetches once expired', async () => {
    let clock = 1_000
    const cache = createServerPublicTtlCache({ now: () => clock })
    const loader = vi.fn()
      .mockResolvedValueOnce({ version: 1 })
      .mockResolvedValueOnce({ version: 2 })

    expect(await cache.getOrLoad('k', loader)).toEqual({ version: 1 })
    clock += DEFAULT_SSR_PUBLIC_CACHE_TTL_MS - 1
    expect(await cache.getOrLoad('k', loader)).toEqual({ version: 1 })
    expect(loader).toHaveBeenCalledTimes(1)

    clock += 1
    expect(await cache.getOrLoad('k', loader)).toEqual({ version: 2 })
    expect(loader).toHaveBeenCalledTimes(2)
  })

  it('coalesces 10 concurrent cold requests into 1 upstream call and isolates returned clones', async () => {
    const cache = createServerPublicTtlCache()
    const gate = deferred<{ nested: { items: string[] } }>()
    const loader = vi.fn(() => gate.promise)

    const requests = Array.from({ length: 10 }, () => cache.getOrLoad('shared', loader))
    expect(loader).toHaveBeenCalledTimes(1)

    gate.resolve({ nested: { items: ['a'] } })
    const results = await Promise.all(requests)

    results[0]!.nested.items.push('mutated-by-caller-0')
    expect(results[1]!.nested.items).toEqual(['a'])

    const cachedAgain = await cache.getOrLoad('shared', loader)
    expect(cachedAgain.nested.items).toEqual(['a'])
    expect(loader).toHaveBeenCalledTimes(1)
  })

  it('does not cache errors and allows the next request to retry cleanly', async () => {
    const cache = createServerPublicTtlCache()
    const loader = vi.fn()
      .mockRejectedValueOnce(new Error('upstream 503'))
      .mockResolvedValueOnce({ ok: true })

    await expect(cache.getOrLoad('flaky', loader)).rejects.toThrow('upstream 503')
    expect(await cache.getOrLoad('flaky', loader)).toEqual({ ok: true })
    expect(loader).toHaveBeenCalledTimes(2)
  })

  it('bypasses cached entries on bypassCache and prevents older in-flight responses from overwriting fresh data', async () => {
    const cache = createServerPublicTtlCache()
    const staleGate = deferred<{ value: string }>()
    const freshGate = deferred<{ value: string }>()

    const staleReq = cache.getOrLoad('k', () => staleGate.promise)
    const freshReq = cache.getOrLoad('k', () => freshGate.promise, { bypassCache: true })

    freshGate.resolve({ value: 'fresh' })
    expect(await freshReq).toEqual({ value: 'fresh' })

    staleGate.resolve({ value: 'stale' })
    expect(await staleReq).toEqual({ value: 'stale' })

    const after = await cache.getOrLoad('k', async () => ({ value: 'unexpected' }))
    expect(after).toEqual({ value: 'fresh' })
  })
})

describe('SSR cross-request caching for useSiteSettings and useContentTaxonomyCatalog', () => {
  beforeEach(() => {
    setSsrCacheRuntimeForTests(true)
    resetSsrPublicCache()
    runtime.apiBase = 'http://localhost:8080'
    apiMocks.fetchPublicSiteSettings.mockReset()
    apiMocks.fetchContentTaxonomy.mockReset()
  })

  afterEach(() => {
    setSsrCacheRuntimeForTests(false)
    resetSsrPublicCache()
    while (scopes.length) scopes.pop()?.stop()
  })

  it('makes 0 additional upstream calls on a second SSR NuxtApp within the 30s TTL window', async () => {
    vi.useFakeTimers()
    apiMocks.fetchPublicSiteSettings.mockResolvedValue({ site: { siteName: 'CachedSite' } })
    apiMocks.fetchContentTaxonomy.mockResolvedValue(sampleTaxonomy())

    const firstApp = createMockApp()
    const firstSettings = withinApp(firstApp, () => useSiteSettings())
    await firstSettings.ensureLoaded()
    const firstTaxonomy = withinApp(firstApp, () => useContentTaxonomyCatalog())
    await firstApp.asyncPromises['content-taxonomy']
    expect(firstTaxonomy.catalog.value.terms).toHaveLength(1)

    const secondApp = createMockApp()
    const secondSettings = withinApp(secondApp, () => useSiteSettings())
    await secondSettings.ensureLoaded()
    const secondTaxonomy = withinApp(secondApp, () => useContentTaxonomyCatalog())
    await secondApp.asyncPromises['content-taxonomy']

    expect(apiMocks.fetchPublicSiteSettings).toHaveBeenCalledTimes(1)
    expect(apiMocks.fetchContentTaxonomy).toHaveBeenCalledTimes(1)
    expect(secondSettings.site.value.siteName).toBe('CachedSite')
    expect(secondTaxonomy.catalog.value.terms).toHaveLength(1)

    // After 30s TTL expiry, a new SSR request fetches fresh data.
    vi.advanceTimersByTime(DEFAULT_SSR_PUBLIC_CACHE_TTL_MS)
    const thirdApp = createMockApp()
    const thirdSettings = withinApp(thirdApp, () => useSiteSettings())
    await thirdSettings.ensureLoaded()
    withinApp(thirdApp, () => useContentTaxonomyCatalog())
    await thirdApp.asyncPromises['content-taxonomy']

    expect(apiMocks.fetchPublicSiteSettings).toHaveBeenCalledTimes(2)
    expect(apiMocks.fetchContentTaxonomy).toHaveBeenCalledTimes(2)
  })

  it('coalesces 10 concurrent cold SSR NuxtApp requests into 1 settings and 1 taxonomy fetch', async () => {
    const settingsGate = deferred<object>()
    const taxonomyGate = deferred<ContentTaxonomyCatalog>()
    apiMocks.fetchPublicSiteSettings.mockReturnValue(settingsGate.promise)
    apiMocks.fetchContentTaxonomy.mockReturnValue(taxonomyGate.promise)

    const apps = Array.from({ length: 10 }, () => createMockApp())
    const settingsPromises = apps.map((app) => {
      const composable = withinApp(app, () => useSiteSettings())
      return composable.ensureLoaded().then(() => composable)
    })
    const taxonomyComposables = apps.map(app => withinApp(app, () => useContentTaxonomyCatalog()))

    expect(apiMocks.fetchPublicSiteSettings).toHaveBeenCalledTimes(1)
    expect(apiMocks.fetchContentTaxonomy).toHaveBeenCalledTimes(1)

    settingsGate.resolve({ site: { siteName: 'Coalesced' } })
    taxonomyGate.resolve(sampleTaxonomy('并发命中'))

    const resolvedSettings = await Promise.all(settingsPromises)
    await Promise.all(apps.map(app => app.asyncPromises['content-taxonomy']))

    expect(resolvedSettings.every(item => item.site.value.siteName === 'Coalesced')).toBe(true)
    expect(taxonomyComposables.every(item => item.catalog.value.terms[0]?.nameZh === '并发命中')).toBe(true)
  })

  it('isolates per-request useState across SSR NuxtApp instances even on warm cache hits', async () => {
    apiMocks.fetchPublicSiteSettings.mockResolvedValue({ site: { siteName: 'Original' } })

    const firstApp = createMockApp()
    const first = withinApp(firstApp, () => useSiteSettings())
    await first.ensureLoaded()
    first.settings.value.site.siteName = 'MutatedInFirstRequest'
    first.error.value = 'request-local-error'

    const secondApp = createMockApp()
    const second = withinApp(secondApp, () => useSiteSettings())
    await second.ensureLoaded()

    expect(apiMocks.fetchPublicSiteSettings).toHaveBeenCalledTimes(1)
    expect(second.site.value.siteName).toBe('Original')
    expect(second.error.value).toBeNull()
    expect(second.loaded.value).toBe(true)
  })

  it('bypasses the server cache on refresh() and invalidate() to fetch fresh settings', async () => {
    apiMocks.fetchPublicSiteSettings
      .mockResolvedValueOnce({ site: { siteName: 'V1' } })
      .mockResolvedValueOnce({ site: { siteName: 'V2' } })
      .mockResolvedValueOnce({ site: { siteName: 'V3' } })

    const firstApp = createMockApp()
    const first = withinApp(firstApp, () => useSiteSettings())
    await first.ensureLoaded()
    expect(first.site.value.siteName).toBe('V1')

    await first.refresh()
    expect(first.site.value.siteName).toBe('V2')
    expect(apiMocks.fetchPublicSiteSettings).toHaveBeenCalledTimes(2)

    first.invalidate()
    const secondApp = createMockApp()
    const second = withinApp(secondApp, () => useSiteSettings())
    await second.ensureLoaded()
    expect(second.site.value.siteName).toBe('V3')
    expect(apiMocks.fetchPublicSiteSettings).toHaveBeenCalledTimes(3)
  })

  it('does not poison the server cache when an upstream fetch fails', async () => {
    apiMocks.fetchPublicSiteSettings
      .mockRejectedValueOnce(new Error('settings down'))
      .mockResolvedValueOnce({ site: { siteName: 'Recovered' } })
    apiMocks.fetchContentTaxonomy
      .mockRejectedValueOnce(new Error('taxonomy down'))
      .mockResolvedValueOnce(sampleTaxonomy('恢复'))

    const failedApp = createMockApp()
    const failedSettings = withinApp(failedApp, () => useSiteSettings())
    await failedSettings.ensureLoaded()
    withinApp(failedApp, () => useContentTaxonomyCatalog())
    await failedApp.asyncPromises['content-taxonomy']

    expect(failedSettings.loaded.value).toBe(false)
    expect(failedSettings.error.value).toBe('settings down')

    const retryApp = createMockApp()
    const retrySettings = withinApp(retryApp, () => useSiteSettings())
    await retrySettings.ensureLoaded()
    const retryTaxonomy = withinApp(retryApp, () => useContentTaxonomyCatalog())
    await retryApp.asyncPromises['content-taxonomy']

    expect(apiMocks.fetchPublicSiteSettings).toHaveBeenCalledTimes(2)
    expect(apiMocks.fetchContentTaxonomy).toHaveBeenCalledTimes(2)
    expect(retrySettings.loaded.value).toBe(true)
    expect(retrySettings.site.value.siteName).toBe('Recovered')
    expect(retryTaxonomy.catalog.value.terms[0]?.nameZh).toBe('恢复')
  })

  it('separates server cache entries by normalized apiBase', async () => {
    apiMocks.fetchPublicSiteSettings
      .mockResolvedValueOnce({ site: { siteName: 'OriginA' } })
      .mockResolvedValueOnce({ site: { siteName: 'OriginB' } })
    apiMocks.fetchContentTaxonomy
      .mockResolvedValueOnce(sampleTaxonomy('分区A'))
      .mockResolvedValueOnce(sampleTaxonomy('分区B'))

    runtime.apiBase = 'https://a.example.com/'
    const appA1 = createMockApp()
    const settingsA1 = withinApp(appA1, () => useSiteSettings())
    await settingsA1.ensureLoaded()
    withinApp(appA1, () => useContentTaxonomyCatalog())
    await appA1.asyncPromises['content-taxonomy']

    // Same origin without trailing slash hits the same normalized cache entry.
    runtime.apiBase = 'https://a.example.com'
    const appA2 = createMockApp()
    const settingsA2 = withinApp(appA2, () => useSiteSettings())
    await settingsA2.ensureLoaded()
    withinApp(appA2, () => useContentTaxonomyCatalog())
    await appA2.asyncPromises['content-taxonomy']

    expect(apiMocks.fetchPublicSiteSettings).toHaveBeenCalledTimes(1)
    expect(apiMocks.fetchContentTaxonomy).toHaveBeenCalledTimes(1)
    expect(settingsA2.site.value.siteName).toBe('OriginA')

    // Different apiBase uses a separate cache key.
    runtime.apiBase = 'https://b.example.com'
    const appB = createMockApp()
    const settingsB = withinApp(appB, () => useSiteSettings())
    await settingsB.ensureLoaded()
    const taxonomyB = withinApp(appB, () => useContentTaxonomyCatalog())
    await appB.asyncPromises['content-taxonomy']

    expect(apiMocks.fetchPublicSiteSettings).toHaveBeenCalledTimes(2)
    expect(apiMocks.fetchContentTaxonomy).toHaveBeenCalledTimes(2)
    expect(settingsB.site.value.siteName).toBe('OriginB')
    expect(taxonomyB.catalog.value.terms[0]?.nameZh).toBe('分区B')
  })

  it('preloads public site settings through the parallel siteSettings.server.ts plugin', async () => {
    apiMocks.fetchPublicSiteSettings.mockResolvedValue({ site: { siteName: 'Preloaded' } })

    const plugin = siteSettingsServerPlugin as unknown as {
      name?: string
      parallel?: boolean
      setup: () => Promise<void>
    }
    expect(plugin.name).toBe('site-settings')
    expect(plugin.parallel).toBe(true)

    const app = createMockApp()
    await withinApp(app, () => plugin.setup())
    const settings = withinApp(app, () => useSiteSettings())

    expect(settings.loaded.value).toBe(true)
    expect(settings.site.value.siteName).toBe('Preloaded')
    expect(apiMocks.fetchPublicSiteSettings).toHaveBeenCalledTimes(1)
  })
})
