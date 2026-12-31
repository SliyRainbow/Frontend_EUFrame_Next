import { effectScope, nextTick, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtAppMock } from '#imports'
import type { FetchOptions } from '../../app/services/http'
import {
  batchDeleteMediaAssets,
  getMediaAssetAccess,
  listMediaAssets,
  lookupMediaAssets
} from '../../app/features/media/api/assets'
import type { MediaAssetSummary } from '../../app/features/media/model/asset'
import { useMediaAssetCatalog } from '../../app/composables/media/useMediaAssetCatalog'
import { useMediaAssetAccess } from '../../app/composables/media/useMediaAssetAccess'

function asset(id: string): MediaAssetSummary {
  return {
    id,
    originalFilename: `${id}.png`,
    kind: 'IMAGE',
    mimeType: 'image/png',
    byteSize: 100,
    width: 10,
    height: 10,
    durationMs: null,
    status: 'READY',
    createdAt: '2026-08-06T10:00:00Z',
    previewable: true
  }
}

beforeEach(() => resetNuxtAppMock())

describe('content media asset API', () => {
  it('keeps large media IDs as strings for catalog and lookup', async () => {
    const fetcher = vi.fn(async (url: string) => {
      if (url.endsWith('/lookup')) return { data: [asset('9223372036854775807')] }
      return { data: { items: [asset('9007199254740993')], nextCursor: 'cursor-2' } }
    })

    const page = await listMediaAssets({ kind: 'IMAGE' }, { apiBase: '/backend', fetcher: fetcher as never })
    const lookup = await lookupMediaAssets(['9223372036854775807', '2'], { fetcher: fetcher as never })

    expect(page.items[0]?.id).toBe('9007199254740993')
    expect(lookup[0]?.id).toBe('9223372036854775807')
    expect(fetcher).toHaveBeenNthCalledWith(1, '/api/v1/media', expect.objectContaining({
      baseURL: '/backend',
      credentials: 'include',
      query: { kind: 'IMAGE', status: 'READY', size: 30 }
    }))
    expect(fetcher).toHaveBeenNthCalledWith(2, '/api/v1/media/lookup', expect.objectContaining({
      query: { ids: '9223372036854775807,2' }
    }))
  })

  it('deduplicates lookup IDs and skips an empty lookup', async () => {
    const fetcher = vi.fn(async () => ({ data: [asset('1')] }))
    await lookupMediaAssets(['1', '1', '2'], { fetcher: fetcher as never })
    const firstCall = fetcher.mock.calls[0] as unknown as [string, FetchOptions]
    expect(firstCall[1].query).toEqual({ ids: '1,2' })

    expect(await lookupMediaAssets([], { fetcher: fetcher as never })).toEqual([])
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('requests the preview address and reads the resource representation', async () => {
    const fetcher = vi.fn(async () => ({ data: { url: 'https://cdn.example/signed', expiresAt: '2026-08-06T11:00:00Z' } }))
    const access = await getMediaAssetAccess('a/b', { fetcher: fetcher as never })

    expect(access.url).toContain('/signed')
    const [path, options] = fetcher.mock.calls[0] as unknown as [string, FetchOptions]
    expect(path).toBe('/api/v1/media/a%2Fb/grants')
    // 只有站内地址：不再让调用方挑 inline/attachment
    expect(options.query).toBeUndefined()
    expect(options.method).toBe('POST')
    expect(options.body).toEqual({ purpose: 'PREVIEW' })
  })

  it('trims and clamps keyword to 100 chars when listing media assets', async () => {
    const fetcher = vi.fn(async () => ({ data: { items: [asset('1')] } }))
    await listMediaAssets({ keyword: `  ${'x'.repeat(115)}  ` }, { fetcher: fetcher as never })
    const [, options] = fetcher.mock.calls[0] as unknown as [string, FetchOptions]
    expect(options.query).toEqual({ status: 'READY', keyword: 'x'.repeat(100), size: 30 })
  })

  it('calls POST /api/v1/media/batch/delete with deduplicated IDs capped at 50 and normalizes response IDs', async () => {
    const fetcher = vi.fn(async () => ({
      data: {
        succeeded: [1001],
        failed: [{ id: 1002, status: 409, reason: 'Asset is in use' }]
      }
    }))

    const ids = Array.from({ length: 55 }, (_, i) => String(1001 + i))
    const result = await batchDeleteMediaAssets(['1001', ...ids], { fetcher: fetcher as never })

    const [path, options] = fetcher.mock.calls[0] as unknown as [string, FetchOptions]
    expect(path).toBe('/api/v1/media/batch/delete')
    expect(options.method).toBe('POST')
    expect((options.body as { assetIds: string[] }).assetIds).toHaveLength(50)
    expect(result).toEqual({
      succeeded: ['1001'],
      failed: [{ id: '1002', status: 409, reason: 'Asset is in use' }]
    })

    expect(await batchDeleteMediaAssets([], { fetcher: fetcher as never })).toEqual({ succeeded: [], failed: [] })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})

describe('useMediaAssetCatalog', () => {
  it('loads cursor pages, deduplicates items, and stops after the last page', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce({ data: { items: [asset('1'), asset('2')], nextCursor: 'next' } })
      .mockResolvedValueOnce({ data: { items: [asset('2'), asset('3')] } })
    const scope = effectScope()
    const catalog = scope.run(() => useMediaAssetCatalog({ kind: ref('IMAGE'), fetcher: fetcher as never }))!

    await catalog.loadMore()
    await catalog.loadMore()
    await catalog.loadMore()

    expect(catalog.items.value.map(item => item.id)).toEqual(['1', '2', '3'])
    expect(catalog.hasMore.value).toBe(false)
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect((fetcher.mock.calls[1]?.[1] as FetchOptions).query).toEqual({
      kind: 'IMAGE', status: 'READY', cursor: 'next', size: 30
    })
    scope.stop()
  })

  it('reloads from the first page for a new kind', async () => {
    const kind = ref<'IMAGE' | 'VIDEO'>('IMAGE')
    const fetcher = vi.fn()
      .mockResolvedValueOnce({ data: { items: [asset('1')] } })
      .mockResolvedValueOnce({ data: { items: [{ ...asset('2'), kind: 'VIDEO' }] } })
    const scope = effectScope()
    const catalog = scope.run(() => useMediaAssetCatalog({ kind, fetcher: fetcher as never }))!

    await catalog.loadMore()
    kind.value = 'VIDEO'
    await nextTick()
    await catalog.reload()

    expect(catalog.items.value.map(item => item.id)).toEqual(['2'])
    expect((fetcher.mock.calls[1]?.[1] as FetchOptions).query).toEqual({ kind: 'VIDEO', status: 'READY', size: 30 })
    scope.stop()
  })
})

describe('useMediaAssetAccess', () => {
  it('reuses an in-memory URL until its expiry safety window', async () => {
    let now = Date.parse('2026-08-06T10:00:00Z')
    const fetcher = vi.fn()
      .mockResolvedValueOnce({ data: { url: 'https://cdn.example/one', expiresAt: '2026-08-06T10:01:00Z' } })
      .mockResolvedValueOnce({ data: { url: 'https://cdn.example/two', expiresAt: '2026-08-06T10:03:00Z' } })
    const scope = effectScope()
    const access = scope.run(() => useMediaAssetAccess({ fetcher: fetcher as never, now: () => now }))!

    expect(await access.resolve('asset-1')).toContain('/one')
    now += 30_000
    expect(await access.resolve('asset-1')).toContain('/one')
    expect(fetcher).toHaveBeenCalledTimes(1)

    now += 26_000
    expect(await access.resolve('asset-1')).toContain('/two')
    expect(fetcher).toHaveBeenCalledTimes(2)
    scope.stop()
  })

  it('deduplicates concurrent access requests without localStorage or Pinia', async () => {
    let complete!: (value: { data: { url: string, expiresAt: string } }) => void
    const fetcher = vi.fn(() => new Promise((resolve) => { complete = resolve }))
    const scope = effectScope()
    const first = scope.run(() => useMediaAssetAccess({ fetcher: fetcher as never, expirySkewMs: 0 }))!
    const second = scope.run(() => useMediaAssetAccess({ fetcher: fetcher as never, expirySkewMs: 0 }))!

    const firstRequest = first.resolve('asset-2')
    const secondRequest = second.resolve('asset-2')
    complete({ data: { url: 'https://cdn.example/shared', expiresAt: '2099-01-01T00:00:00Z' } })

    await expect(firstRequest).resolves.toContain('/shared')
    await expect(secondRequest).resolves.toContain('/shared')
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(window.localStorage.length).toBe(0)
    scope.stop()
  })
})
