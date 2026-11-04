import { ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultPublicSettings, normalizePublicSettings, useSiteSettings } from '../../app/composables/system/useSiteSettings'
import { useFileUpload } from '../../app/composables/ui/useFileUpload'

const isAuthenticated = ref(true)
const tasks = vi.hoisted(() => ({
  created: [] as Array<{ file: File, options: Record<string, unknown> }>,
  outcome: 'completed' as 'completed' | 'failed'
}))

vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => ({ isAuthenticated }) }))
vi.mock('../../app/runtime/media-upload.client', () => ({
  UploadTask: class {
    status = 'idle'
    error: Error | null = null
    completion: { assetId?: string } | null = null

    constructor(readonly file: File, readonly options: Record<string, unknown>) {
      tasks.created.push({ file, options })
    }

    async start() {
      if (tasks.outcome === 'failed') {
        this.status = 'failed'
        this.error = new Error('图片尺寸过大')
        throw this.error
      }
      this.status = 'completed'
      this.completion = { assetId: '501' }
    }
  }
}))

describe('useFileUpload', () => {
  beforeEach(() => {
    tasks.created.length = 0
    tasks.outcome = 'completed'
    useSiteSettings().settings.value = normalizePublicSettings({
      upload: { siteImage: { extensions: ['png', 'webp'], maxBytes: 1024 * 1024 } }
    })
  })

  afterEach(() => {
    useSiteSettings().settings.value = defaultPublicSettings()
  })

  it('checks site images against the upload settings before sending them', async () => {
    const { upload, error } = useFileUpload()

    await expect(upload(new File(['x'], 'photo.jpg', { type: 'image/jpeg' }))).rejects.toThrow('「photo.jpg」的格式不支持，这里可以上传 png和webp')
    await expect(upload(new File([new Uint8Array(1024 * 1024 + 1)], 'big.png', { type: 'image/png' }))).rejects.toThrow('「big.png」超过了 1 MB 的上限')
    expect(error.value).toBeInstanceOf(Error)
    expect(tasks.created).toHaveLength(0)
  })

  it('uploads through the shared media pipeline and returns the site address of the new asset', async () => {
    const { upload, accept, lastUrl } = useFileUpload()

    await expect(upload(new File(['x'], 'avatar.png', { type: 'image/png' }))).resolves.toBe('/api/content/media-assets/501/content')
    expect(lastUrl.value).toBe('/api/content/media-assets/501/content')
    expect(accept.value).toBe('.png,.webp')
    // 默认公开展示；不记待续传的上传
    expect(tasks.created[0]?.options).toMatchObject({ mediaKind: 'IMAGE', purpose: 'PUBLIC_IMAGE', storage: null })
  })

  it('keeps images only their owner sees private', async () => {
    const { upload } = useFileUpload()

    await upload(new File(['x'], 'sky.png', { type: 'image/png' }), { visibility: 'private' })

    expect(tasks.created[0]?.options).toMatchObject({ purpose: 'PRIVATE_IMAGE' })
  })

  it('reports what the server refused', async () => {
    tasks.outcome = 'failed'
    const { upload, error, uploading } = useFileUpload()

    await expect(upload(new File(['x'], 'huge.png', { type: 'image/png' }))).rejects.toThrow('图片尺寸过大')
    expect(error.value).toBeInstanceOf(Error)
    expect(uploading.value).toBe(false)
  })
})
