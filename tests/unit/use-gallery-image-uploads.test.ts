import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, type EffectScope } from 'vue'
import { createFakeMediaUpload, settleUploads } from '../fixtures/fake-media-upload'
import { defaultPublicSettings, normalizePublicSettings, useSiteSettings } from '../../app/composables/system/useSiteSettings'

const fake = vi.hoisted(() => ({ current: null as ReturnType<typeof import('../fixtures/fake-media-upload')['createFakeMediaUpload']> | null }))

vi.mock('../../app/composables/content/useMediaUpload', () => ({
  useMediaUpload: () => fake.current!.handle
}))

// 名额是模块级单例，限流本身由 media-upload-slots.test.ts 覆盖；这里放开，免得上一个用例没传完的任务占着名额
vi.mock('../../app/runtime/media-upload-slots.client', () => ({
  batchUploadSlots: { run: <T>(task: () => Promise<T>) => task() }
}))

const { useGalleryImageUploads } = await import('../../app/composables/content/useGalleryImageUploads')

function image(name: string) {
  return new File(['x'], name, { type: 'image/png' })
}

describe('useGalleryImageUploads', () => {
  let scope: EffectScope
  let delivered: string[][]
  let remaining: number

  beforeEach(() => {
    fake.current = createFakeMediaUpload()
    scope = effectScope()
    delivered = []
    remaining = 200
    vi.spyOn(URL, 'createObjectURL').mockImplementation(file => `blob:${(file as File).name}`)
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
  })

  afterEach(() => {
    scope.stop()
    vi.restoreAllMocks()
    useSiteSettings().settings.value = defaultPublicSettings()
  })

  function setup() {
    return scope.run(() => useGalleryImageUploads({
      remaining: () => remaining,
      onUploaded: ids => delivered.push(ids)
    }))!
  }

  it('delivers uploads in the order they were chosen even when a later one finishes first', async () => {
    const uploads = setup()
    uploads.add([image('a.png'), image('b.png')])
    await settleUploads()
    const [first, second] = fake.current!.created

    second!.complete('202')
    await settleUploads()
    expect(delivered).toEqual([])
    expect(uploads.pending.value.map(item => item.status)).toEqual(['uploading', 'completed'])

    first!.complete('201')
    await settleUploads()
    expect(delivered).toEqual([['201', '202']])
    expect(uploads.pending.value).toEqual([])
    expect(uploads.previewFor('202')).toBe('blob:b.png')
  })

  it('does not let a failed upload hold back the ones after it, and can retry it', async () => {
    const uploads = setup()
    uploads.add([image('a.png'), image('b.png')])
    await settleUploads()
    const [first, second] = fake.current!.created

    first!.fail()
    second!.complete('202')
    await settleUploads()
    expect(delivered).toEqual([['202']])
    expect(uploads.pending.value.map(item => item.status)).toEqual(['failed'])

    uploads.retry(first!.id)
    await settleUploads()
    first!.complete('201')
    await settleUploads()
    expect(delivered).toEqual([['202'], ['201']])
    expect(first!.starts).toBe(2)
  })

  it('reports files that are not images or do not fit under the gallery limit', () => {
    remaining = 1
    const uploads = setup()

    uploads.add([image('a.png'), new File(['x'], 'notes.txt', { type: 'text/plain' }), image('b.png'), image('c.png')])

    expect(fake.current!.created.map(task => task.file.name)).toEqual(['a.png'])
    expect(uploads.rejection.value).toEqual({ unsupported: ['notes.txt'], overflow: 2 })
  })

  it('follows the image rules from the upload settings', () => {
    useSiteSettings().settings.value = normalizePublicSettings({ upload: { image: { extensions: ['png'], maxBytes: 4 } } })
    const uploads = setup()

    uploads.add([image('small.png'), new File(['too large'], 'large.png', { type: 'image/png' }), new File(['x'], 'photo.webp', { type: 'image/webp' })])

    expect(fake.current!.created.map(task => task.file.name)).toEqual(['small.png'])
    expect(uploads.rejection.value).toEqual({ unsupported: ['large.png', 'photo.webp'], overflow: 0 })
  })

  it('cancels a pending upload and releases its preview', async () => {
    const uploads = setup()
    uploads.add([image('a.png'), image('b.png')])
    await settleUploads()
    const [first, second] = fake.current!.created
    second!.complete('202')
    await settleUploads()

    uploads.dismiss(first!.id)

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:a.png')
    expect(delivered).toEqual([['202']])
  })
})
