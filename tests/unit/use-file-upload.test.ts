import { effectScope, ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultPublicSettings, normalizePublicSettings, useSiteSettings } from '../../app/composables/system/useSiteSettings'
import { useFileUpload } from '../../app/composables/ui/useFileUpload'

const isAuthenticated = ref(true)
const sessionKey = ref('A')
const tasks = vi.hoisted(() => ({
  created: [] as Array<{ file: File, options: Record<string, unknown> }>,
  outcome: 'completed' as 'completed' | 'failed',
  next: null as Promise<void> | null,
  disposed: 0
}))

vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => ({ isAuthenticated, sessionKey }) }))
vi.mock('../../app/runtime/mediaUpload.client', () => ({
  UploadTask: class {
    status = 'idle'
    error: Error | null = null
    completion: { assetId?: string } | null = null

    constructor(readonly file: File, readonly options: Record<string, unknown>) {
      tasks.created.push({ file, options })
    }

    async start() {
      const next = tasks.next
      tasks.next = null
      if (next) await next
      if (tasks.outcome === 'failed') {
        this.status = 'failed'
        this.error = new Error('图片尺寸过大')
        throw this.error
      }
      this.status = 'completed'
      this.completion = { assetId: '501' }
    }

    dispose() { tasks.disposed++ }
  }
}))

describe('useFileUpload', () => {
  let scope: ReturnType<typeof effectScope>
  const setup = () => scope.run(() => useFileUpload())!

  beforeEach(() => {
    scope = effectScope()
    sessionKey.value = 'A'
    isAuthenticated.value = true
    tasks.created.length = 0
    tasks.outcome = 'completed'
    tasks.next = null
    tasks.disposed = 0
    useSiteSettings().settings.value = normalizePublicSettings({
      upload: { image: { extensions: ['png', 'webp'], maxBytes: 1024 * 1024 } }
    })
  })

  afterEach(() => {
    scope.stop()
    useSiteSettings().settings.value = defaultPublicSettings()
  })

  it('checks site images against the upload settings before sending them', async () => {
    const { upload, error } = setup()

    await expect(upload(new File(['x'], 'photo.jpg', { type: 'image/jpeg' }))).rejects.toThrow('「photo.jpg」的格式不支持，这里可以上传 png和webp')
    await expect(upload(new File([new Uint8Array(1024 * 1024 + 1)], 'big.png', { type: 'image/png' }))).rejects.toThrow('「big.png」超过了 1 MB 的上限')
    expect(error.value).toBeInstanceOf(Error)
    expect(tasks.created).toHaveLength(0)
  })

  it('uploads through the shared media pipeline and returns the site address of the new asset', async () => {
    const { upload, accept, lastUrl } = setup()

    await expect(upload(new File(['x'], 'avatar.png', { type: 'image/png' }))).resolves.toBe('/api/v1/media/501/content')
    expect(lastUrl.value).toBe('/api/v1/media/501/content')
    expect(accept.value).toBe('.png,.webp')
    // 默认公开展示；不记待续传的上传
    expect(tasks.created[0]?.options).toMatchObject({ mediaKind: 'IMAGE', purpose: 'PUBLIC_IMAGE', storage: null })
  })

  it('keeps images only their owner sees private', async () => {
    const { upload } = setup()

    await upload(new File(['x'], 'sky.png', { type: 'image/png' }), { visibility: 'private' })

    expect(tasks.created[0]?.options).toMatchObject({ purpose: 'PRIVATE_IMAGE' })
  })

  it('reports what the server refused', async () => {
    tasks.outcome = 'failed'
    const { upload, error, uploading } = setup()

    await expect(upload(new File(['x'], 'huge.png', { type: 'image/png' }))).rejects.toThrow('图片尺寸过大')
    expect(error.value).toBeInstanceOf(Error)
    expect(uploading.value).toBe(false)
  })

  it('disposes old account uploads and cannot return their URLs to the new account', async () => {
    let release!: () => void
    tasks.next = new Promise((resolve) => { release = resolve })
    const uploader = setup()
    const old = uploader.upload(new File(['x'], 'private.png', { type: 'image/png' }))
    const rejected = expect(old).rejects.toMatchObject({ name: 'AbortError' })
    await flushPromises()
    sessionKey.value = 'B'
    expect(tasks.disposed).toBe(1)
    expect(uploader.uploading.value).toBe(false)
    expect(uploader.lastUrl.value).toBeNull()
    let finishNew!: () => void
    tasks.next = new Promise((resolve) => { finishNew = resolve })
    const fresh = uploader.upload(new File(['y'], 'new.png', { type: 'image/png' }))
    await flushPromises()
    release()
    await rejected
    expect(uploader.uploading.value).toBe(true)
    expect(uploader.error.value).toBeNull()
    finishNew()
    await expect(fresh).resolves.toBe('/api/v1/media/501/content')
    expect(uploader.uploading.value).toBe(false)
  })

  it('does not create an upload after its owning scope has been disposed', async () => {
    const uploader = setup()
    scope.stop()
    await expect(uploader.upload(new File(['x'], 'private.png', { type: 'image/png' })))
      .rejects.toMatchObject({ name: 'AbortError' })
    expect(tasks.created).toHaveLength(0)
  })

  it('keeps uploading state accurate when concurrent uploads settle out of order', async () => {
    let releaseFirst!: () => void
    let releaseSecond!: () => void
    const uploader = setup()

    tasks.next = new Promise((resolve) => { releaseFirst = resolve })
    const first = uploader.upload(new File(['1'], 'first.png', { type: 'image/png' }))
    await flushPromises()
    expect(uploader.uploading.value).toBe(true)

    tasks.next = new Promise((resolve) => { releaseSecond = resolve })
    const second = uploader.upload(new File(['2'], 'second.png', { type: 'image/png' }))
    await flushPromises()
    expect(uploader.uploading.value).toBe(true)

    // Second finishes before first -> uploading must remain true
    releaseSecond()
    await expect(second).resolves.toBe('/api/v1/media/501/content')
    expect(uploader.uploading.value).toBe(true)

    // First finishes -> uploading becomes false
    releaseFirst()
    await expect(first).resolves.toBe('/api/v1/media/501/content')
    expect(uploader.uploading.value).toBe(false)
  })
})
