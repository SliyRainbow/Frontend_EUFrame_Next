import { defineComponent, ref } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import { useMediaLibrary } from '../../app/composables/media/useMediaLibrary'
import { ApiError } from '../../app/services/http'
import type { MediaAssetCatalogPage, MediaAssetSummary } from '../../app/features/media/model/asset'

const api = vi.hoisted(() => ({
  listMediaAssets: vi.fn(),
  renameMediaAsset: vi.fn(),
  deleteMediaAsset: vi.fn(),
  batchDeleteMediaAssets: vi.fn()
}))
vi.mock('../../app/features/media/api/assets', () => api)
const session = { sessionKey: ref('A'), isAuthenticated: ref(true) }
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))
const item = (id: string): MediaAssetSummary => ({ id, originalFilename: `${id}.png`, kind: 'IMAGE', mimeType: 'image/png', byteSize: 100,
  width: 100, height: 100, durationMs: null, status: 'READY', createdAt: '2026-11-06T00:00:00Z', previewable: true })
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}
function setup() {
  let library!: ReturnType<typeof useMediaLibrary>
  const wrapper = mount(defineComponent({ setup() { library = useMediaLibrary(); return () => null } }))
  return { library, wrapper }
}

describe('media library ownership and mutations', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    session.sessionKey.value = 'A'
    session.isAuthenticated.value = true
    Object.values(api).forEach(mock => mock.mockReset())
  })

  it('paginates by cursor and keeps successful renames and deletes in the loaded list', async () => {
    api.listMediaAssets.mockResolvedValueOnce({ items: [item('1')], nextCursor: 'next' })
      .mockResolvedValueOnce({ items: [item('1'), item('2')] })
    const { library, wrapper } = setup()
    await flushPromises()
    await library.load(true)
    expect(api.listMediaAssets.mock.lastCall![0].cursor).toBe('next')
    expect(library.items.value.map(asset => asset.id)).toEqual(['1', '2'])
    await library.rename('1', ' renamed.png ')
    expect(library.items.value[0]!.originalFilename).toBe('renamed.png')
    await library.remove('2')
    expect(library.items.value.map(asset => asset.id)).toEqual(['1'])
    expect(api.listMediaAssets).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })

  it('clears the old account immediately and cannot commit its delayed response', async () => {
    const old = deferred<MediaAssetCatalogPage>()
    api.listMediaAssets.mockReturnValueOnce(old.promise).mockResolvedValueOnce({ items: [item('new-owner')] })
    const { library, wrapper } = setup()
    const signal = api.listMediaAssets.mock.calls[0]![1].signal as AbortSignal
    session.sessionKey.value = 'B'
    expect(signal.aborted).toBe(true)
    expect(library.items.value).toEqual([])
    await flushPromises()
    old.resolve({ items: [item('old-owner')], nextCursor: 'old-cursor' })
    await flushPromises()
    expect(library.items.value.map(asset => asset.id)).toEqual(['new-owner'])
    expect(library.nextCursor.value).toBeUndefined()
    wrapper.unmount()
  })

  it('retains referenced files on delete conflicts and blocks duplicate mutations', async () => {
    api.listMediaAssets.mockResolvedValue({ items: [item('1')] })
    const { library, wrapper } = setup()
    await flushPromises()
    const error = new ApiError(409, '仍被作品引用')
    api.deleteMediaAsset.mockRejectedValueOnce(error)
    await expect(library.remove('1')).rejects.toBe(error)
    expect(library.items.value).toHaveLength(1)
    expect(library.mutating.value).toBe(false)
    const pending = deferred<void>()
    api.renameMediaAsset.mockReturnValueOnce(pending.promise)
    const saving = library.rename('1', 'new.png')
    expect(await library.remove('1')).toBe(false)
    session.isAuthenticated.value = false
    session.sessionKey.value = 'guest'
    pending.resolve()
    expect(await saving).toBe(false)
    expect(library.items.value).toEqual([])
    wrapper.unmount()
  })

  it('wires keyword into listMediaAssets, blocks protected assets from selection, and removes succeeded items on batchRemove', async () => {
    const unused1 = item('1')
    const inUse = { ...item('2'), inUse: true }
    const processing = { ...item('3'), status: 'PROCESSING' as const }
    const uploading = { ...item('4'), status: 'UPLOADING' as const }
    const unused2 = item('5')

    api.listMediaAssets
      .mockResolvedValueOnce({ items: [unused1, inUse, processing, uploading, unused2] })
      .mockResolvedValueOnce({ items: [unused1] })
    api.batchDeleteMediaAssets.mockResolvedValueOnce({
      succeeded: ['1'],
      failed: [{ id: '5', status: 409, reason: 'In use' }]
    })

    const { library, wrapper } = setup()
    await flushPromises()

    expect(library.toggleSelection(inUse)).toBe(false)
    expect(library.toggleSelection(processing)).toBe(false)
    expect(library.toggleSelection(uploading)).toBe(false)
    expect(library.selectedCount.value).toBe(0)

    library.toggleSelectAllUnused()
    expect(library.selectedIds.value).toEqual(['1', '5'])
    expect(library.allUnusedSelected.value).toBe(true)

    const result = await library.batchRemove()
    expect(api.batchDeleteMediaAssets).toHaveBeenCalledWith(['1', '5'], expect.anything())
    expect(result).toEqual({
      succeeded: ['1'],
      failed: [{ id: '5', status: 409, reason: 'In use' }]
    })
    expect(library.items.value.map(asset => asset.id)).toEqual(['2', '3', '4', '5'])
    expect(library.selectedCount.value).toBe(0)

    library.toggleSelection(unused2)
    expect(library.selectedCount.value).toBe(1)

    library.keyword.value = 'cover'
    await flushPromises()
    expect(library.selectedCount.value).toBe(0)
    expect(api.listMediaAssets).toHaveBeenLastCalledWith(
      expect.objectContaining({ keyword: 'cover' }),
      expect.anything()
    )

    wrapper.unmount()
  })
})
