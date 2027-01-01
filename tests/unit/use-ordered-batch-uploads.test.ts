import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, type EffectScope } from 'vue'
import { createFakeMediaUpload, settleUploads } from '../fixtures/fake-media-upload'
import type { OrderedBatchUploadBaseView, OrderedBatchUploadDelivered } from '../../app/composables/content/useOrderedBatchUploads'

const fake = vi.hoisted(() => ({ current: null as ReturnType<typeof import('../fixtures/fake-media-upload')['createFakeMediaUpload']> | null }))

vi.mock('../../app/composables/media/useMediaUpload', () => ({
  useMediaUpload: () => fake.current!.handle
}))

vi.mock('../../app/runtime/mediaUploadSlots.client', () => ({
  batchUploadSlots: { run: <T>(task: () => Promise<T>) => task() }
}))

const { useOrderedBatchUploads } = await import('../../app/composables/content/useOrderedBatchUploads')

function mediaFile(name: string, type = 'image/png') {
  return new File(['x'], name, { type })
}

describe('useOrderedBatchUploads', () => {
  let scope: EffectScope
  let delivered: OrderedBatchUploadDelivered<string>[][]

  beforeEach(() => {
    fake.current = createFakeMediaUpload()
    scope = effectScope()
    delivered = []
    vi.spyOn(URL, 'createObjectURL').mockImplementation(file => `blob:${(file as File).name}`)
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
  })

  afterEach(() => {
    scope.stop()
    vi.restoreAllMocks()
  })

  function setup() {
    return scope.run(() => useOrderedBatchUploads<string, OrderedBatchUploadBaseView & { tag: string }>({
      onDelivered: items => delivered.push(items),
      projectView: (base, tag) => ({ ...base, tag })
    }))!
  }

  it('delivers completed items strictly in enqueue order and preserves metadata and previews', async () => {
    const batch = setup()
    batch.enqueue([
      { file: mediaFile('first.png'), mediaKind: 'IMAGE', meta: 'img-1' },
      { file: mediaFile('second.mp4', 'video/mp4'), mediaKind: 'VIDEO', meta: 'vid-2' },
      { file: mediaFile('third.png'), mediaKind: 'IMAGE', meta: 'img-3' }
    ])
    await settleUploads()
    const [first, second, third] = fake.current!.created

    expect(batch.pending.value.map(item => ({ fileName: item.fileName, tag: item.tag, status: item.status }))).toEqual([
      { fileName: 'first.png', tag: 'img-1', status: 'uploading' },
      { fileName: 'second.mp4', tag: 'vid-2', status: 'uploading' },
      { fileName: 'third.png', tag: 'img-3', status: 'uploading' }
    ])

    third!.complete('303')
    second!.complete('302')
    await settleUploads()
    expect(delivered).toEqual([])
    expect(batch.pending.value.map(item => item.status)).toEqual(['uploading', 'completed', 'completed'])

    first!.complete('301')
    await settleUploads()
    expect(delivered).toEqual([[
      { assetId: '301', meta: 'img-1' },
      { assetId: '302', meta: 'vid-2' },
      { assetId: '303', meta: 'img-3' }
    ]])
    expect(batch.pending.value).toEqual([])
    expect(batch.previewFor('301')).toBe('blob:first.png')
    expect(batch.previewFor('302')).toBe('blob:second.mp4')
    expect(batch.previewFor('303')).toBe('blob:third.png')
  })

  it('does not block later completed items behind a failed entry and supports retrying failed items', async () => {
    const batch = setup()
    batch.enqueue([
      { file: mediaFile('a.png'), mediaKind: 'IMAGE', meta: 'a' },
      { file: mediaFile('b.png'), mediaKind: 'IMAGE', meta: 'b' }
    ])
    await settleUploads()
    const [first, second] = fake.current!.created

    first!.fail()
    second!.complete('402')
    await settleUploads()

    expect(delivered).toEqual([[{ assetId: '402', meta: 'b' }]])
    expect(batch.pending.value).toEqual([{
      id: first!.id,
      fileName: 'a.png',
      previewUrl: 'blob:a.png',
      progress: 0,
      status: 'failed',
      tag: 'a'
    }])

    batch.retry('non-existent')
    batch.retry(first!.id)
    await settleUploads()
    first!.complete('401')
    await settleUploads()

    expect(first!.starts).toBe(2)
    expect(delivered).toEqual([
      [{ assetId: '402', meta: 'b' }],
      [{ assetId: '401', meta: 'a' }]
    ])
    expect(batch.pending.value).toEqual([])
  })

  it('dismisses a pending entry, revokes its object URL, and unblocks subsequent completed items', async () => {
    const batch = setup()
    batch.enqueue([
      { file: mediaFile('blocked.png'), mediaKind: 'IMAGE', meta: 'first' },
      { file: mediaFile('ready.png'), mediaKind: 'IMAGE', meta: 'second' }
    ])
    await settleUploads()
    const [first, second] = fake.current!.created

    second!.complete('502')
    await settleUploads()
    expect(delivered).toEqual([])

    batch.dismiss('unknown-id')
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()

    batch.dismiss(first!.id)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:blocked.png')
    expect(delivered).toEqual([[{ assetId: '502', meta: 'second' }]])
    expect(batch.pending.value).toEqual([])
  })

  it('revokes both pending and delivered preview object URLs on scope dispose', async () => {
    const batch = setup()
    batch.enqueue([
      { file: mediaFile('done.png'), mediaKind: 'IMAGE', meta: 'done' },
      { file: mediaFile('inflight.png'), mediaKind: 'IMAGE', meta: 'inflight' }
    ])
    await settleUploads()
    const [first] = fake.current!.created

    first!.complete('601')
    await settleUploads()
    expect(batch.previewFor('601')).toBe('blob:done.png')
    expect(batch.pending.value).toHaveLength(1)

    scope.stop()

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:inflight.png')
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:done.png')
    expect(batch.previewFor('601')).toBeUndefined()
  })

  it('ignores empty enqueue calls', () => {
    const batch = setup()
    batch.enqueue([])
    expect(batch.entries.value).toEqual([])
    expect(batch.pending.value).toEqual([])
    expect(fake.current!.created).toEqual([])
  })
})
