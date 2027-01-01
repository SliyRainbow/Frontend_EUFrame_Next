/**
 * 售后私有凭证图片上传组件测试。
 *
 * 钉住：始终以 PRIVATE_IMAGE 上传（绝不使用 PUBLIC_IMAGE）；前端校验 JPEG/PNG/WebP、单张 <= 15 MB、
 * 最多 6 张；展示上传进度与取消按钮；支持点击缩略图唤起灯箱、移除已传图片；上传失败展示清晰错误。
 */
import { ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import AfterSaleEvidenceUploader from '../../../app/components/commerce/AfterSaleEvidenceUploader.vue'
import type { MediaUploadTaskView } from '../../../app/composables/media/useMediaUpload'

const lightbox = vi.hoisted(() => ({ openImageLightbox: vi.fn() }))
vi.mock('../../../app/composables/ui/useImageLightbox', () => ({ useImageLightbox: () => lightbox }))

const uploaderMocks = vi.hoisted(() => ({
  createTask: vi.fn(),
  removeTask: vi.fn()
}))

const tasks = ref<MediaUploadTaskView[]>([])
const activeCount = ref(0)

vi.mock('../../../app/composables/media/useMediaUpload', () => ({
  useMediaUpload: () => ({
    tasks,
    pending: ref([]),
    activeCount,
    createTask: uploaderMocks.createTask,
    recover: vi.fn(),
    findPending: vi.fn(() => []),
    removeTask: uploaderMocks.removeTask,
    clearFinished: vi.fn()
  })
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' }
  }
}

function makeFile(name: string, type: string, size = 1024): File {
  const file = new File(['x'], name, { type })
  Object.defineProperty(file, 'size', { value: size })
  return file
}

async function selectFiles(wrapper: ReturnType<typeof mount>, files: File[]) {
  const input = wrapper.get('[data-testid="after-sale-evidence-file-input"]').element as HTMLInputElement
  Object.defineProperty(input, 'files', { value: files, configurable: true })
  await wrapper.get('[data-testid="after-sale-evidence-file-input"]').trigger('change')
}

describe('AfterSaleEvidenceUploader', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    lightbox.openImageLightbox.mockReset()
    tasks.value = []
    activeCount.value = 0
    uploaderMocks.createTask.mockReset()
    uploaderMocks.removeTask.mockReset()
  })

  it('uploads valid images strictly as PRIVATE_IMAGE and emits updated asset IDs', async () => {
    uploaderMocks.createTask.mockImplementation((file: File) => ({
      file,
      status: 'completed',
      completion: { assetId: '9001' },
      error: null,
      start: vi.fn(async () => undefined)
    }))

    const wrapper = mount(AfterSaleEvidenceUploader, {
      props: { modelValue: [] },
      global
    })

    const file = makeFile('damage.jpg', 'image/jpeg', 2048)
    await selectFiles(wrapper, [file])
    await flushPromises()

    expect(uploaderMocks.createTask).toHaveBeenCalledWith(file, 'IMAGE', 'PRIVATE_IMAGE')
    expect(wrapper.emitted('update:modelValue')).toEqual([[['9001']]])
    expect(uploaderMocks.removeTask).toHaveBeenCalledTimes(1)
  })

  it('rejects unsupported MIME types and oversized files (> 15 MB) before uploading', async () => {
    const wrapper = mount(AfterSaleEvidenceUploader, {
      props: { modelValue: [] },
      global
    })

    await selectFiles(wrapper, [makeFile('anim.gif', 'image/gif', 1024)])
    expect(uploaderMocks.createTask).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="after-sale-evidence-error"]').text()).toContain('JPEG、PNG 或 WebP')

    await selectFiles(wrapper, [makeFile('huge.png', 'image/png', 16 * 1024 * 1024)])
    expect(uploaderMocks.createTask).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="after-sale-evidence-error"]').text()).toContain('15 MB')
  })

  it('enforces the 6-image maximum limit and hides the add button at 6 images', async () => {
    const wrapper = mount(AfterSaleEvidenceUploader, {
      props: { modelValue: ['1', '2', '3', '4', '5'] },
      global
    })

    uploaderMocks.createTask.mockImplementation((file: File) => ({
      file,
      status: 'completed',
      completion: { assetId: '6' },
      error: null,
      start: vi.fn(async () => undefined)
    }))

    await selectFiles(wrapper, [
      makeFile('a.webp', 'image/webp', 1024),
      makeFile('b.webp', 'image/webp', 1024)
    ])
    await flushPromises()

    // Only 1 remaining slot -> uploads 1 and shows limit error
    expect(uploaderMocks.createTask).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[data-testid="after-sale-evidence-error"]').text()).toContain('6')
    expect(wrapper.emitted('update:modelValue')).toEqual([[['1', '2', '3', '4', '5', '6']]])

    await wrapper.setProps({ modelValue: ['1', '2', '3', '4', '5', '6'] })
    expect(wrapper.find('[data-testid="after-sale-evidence-add-btn"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="after-sale-evidence-count"]').text()).toBe('6/6')
  })

  it('renders upload progress cards and lets the user cancel an in-flight upload', async () => {
    const fakeTask = { id: 'task-1' }
    tasks.value = [{
      task: fakeTask as never,
      id: 'task-1',
      fileName: 'box.jpg',
      byteSize: 4096,
      status: 'uploading',
      progress: 64,
      speed: 1024,
      uploadedBytes: 2621,
      sessionId: 's1',
      assetId: null,
      error: null
    }]
    activeCount.value = 1

    const wrapper = mount(AfterSaleEvidenceUploader, {
      props: { modelValue: [] },
      global
    })

    const card = wrapper.get('[data-testid="after-sale-evidence-uploading-card"]')
    expect(card.text()).toContain('64%')

    await wrapper.get('[data-testid="after-sale-evidence-cancel-upload"]').trigger('click')
    expect(uploaderMocks.removeTask).toHaveBeenCalledWith(fakeTask)
  })

  it('opens the shared lightbox on thumbnail click and removes an image on remove click', async () => {
    const wrapper = mount(AfterSaleEvidenceUploader, {
      props: { modelValue: ['101', '102'] },
      global
    })

    await wrapper.get('[data-testid="after-sale-evidence-preview-1"]').trigger('click')
    expect(lightbox.openImageLightbox).toHaveBeenCalledWith({
      title: '凭证图片（选填）',
      images: [
        { id: '101', src: '/api/v1/media/101/content', alt: '售后凭证图片 1' },
        { id: '102', src: '/api/v1/media/102/content', alt: '售后凭证图片 2' }
      ],
      index: 1
    })

    await wrapper.get('[data-testid="after-sale-evidence-remove-0"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')).toEqual([[['102']]])
  })

  it('shows an error alert when an upload fails', async () => {
    uploaderMocks.createTask.mockImplementation((file: File) => ({
      file,
      status: 'failed',
      completion: null,
      error: new Error('network down'),
      start: vi.fn(async () => undefined)
    }))

    const wrapper = mount(AfterSaleEvidenceUploader, {
      props: { modelValue: [] },
      global
    })

    await selectFiles(wrapper, [makeFile('broken.jpg', 'image/jpeg', 1024)])
    await flushPromises()

    expect(wrapper.get('[data-testid="after-sale-evidence-error"]').text()).toBeTruthy()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('uploads up to 2 evidence images concurrently, preserves selection order, and keeps partial successes', async () => {
    const releases: Array<() => void> = []
    let active = 0
    let peak = 0

    uploaderMocks.createTask.mockImplementation((file: File) => {
      const task = {
        file,
        status: 'uploading' as 'uploading' | 'completed' | 'failed',
        completion: null as { assetId: string } | null,
        error: null as Error | null,
        start: vi.fn(async () => {
          active += 1
          peak = Math.max(peak, active)
          await new Promise<void>((resolve) => { releases.push(resolve) })
          active -= 1
          if (file.name === 'bad.jpg') {
            task.status = 'failed'
            task.error = new Error('boom')
          } else {
            task.status = 'completed'
            task.completion = { assetId: file.name.replace('.jpg', '') }
          }
        })
      }
      return task
    })

    const wrapper = mount(AfterSaleEvidenceUploader, {
      props: { modelValue: [] },
      global
    })

    await selectFiles(wrapper, [
      makeFile('1.jpg', 'image/jpeg', 1024),
      makeFile('2.jpg', 'image/jpeg', 1024),
      makeFile('bad.jpg', 'image/jpeg', 1024),
      makeFile('4.jpg', 'image/jpeg', 1024)
    ])

    expect(uploaderMocks.createTask).toHaveBeenCalledTimes(2)
    expect(active).toBe(2)

    // Finish second before first
    releases[1]!()
    await flushPromises()
    expect(uploaderMocks.createTask).toHaveBeenCalledTimes(3)

    // Finish first and third (failure), then fourth
    releases[0]!()
    releases[2]!()
    await flushPromises()
    expect(uploaderMocks.createTask).toHaveBeenCalledTimes(4)

    releases[3]!()
    await flushPromises()

    expect(peak).toBe(2)
    expect(wrapper.get('[data-testid="after-sale-evidence-error"]').text()).toBeTruthy()
    expect(wrapper.emitted('update:modelValue')).toEqual([[['1', '2', '4']]])
  })
})
