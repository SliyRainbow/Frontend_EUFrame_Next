/**
 * 商品主图与主图视频一体化网格上传组件测试。
 *
 * 验证同一网格内图片与可选介绍视频的并列方格布局、「我的文件」按类型选入、弹窗视频点播预览及移除行为，
 * 并确认商户侧不再残留旧版「媒体库」文案。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import ProductGalleryUploader from '../../../app/components/merchant/ProductGalleryUploader.vue'

const fileUpload = vi.hoisted(() => ({ upload: vi.fn() }))
vi.mock('../../../app/composables/ui/useFileUpload', () => ({
  useFileUpload: () => ({
    uploading: ref(false),
    upload: fileUpload.upload,
    accept: ref('image/*')
  })
}))

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail })
  return { promise, resolve, reject }
}

function makeImage(name: string): File {
  return new File(['x'], name, { type: 'image/png' })
}

async function selectImages(wrapper: ReturnType<typeof mount>, files: File[]) {
  const input = wrapper.get('[data-testid="product-gallery-file-input"]').element as HTMLInputElement
  Object.defineProperty(input, 'files', { value: files, configurable: true })
  await wrapper.get('[data-testid="product-gallery-file-input"]').trigger('change')
}

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    Teleport: true,
    ShowcaseVideoPlayer: {
      props: ['src', 'poster', 'title', 'active', 'testIdPrefix'],
      template: '<div :data-testid="`${testIdPrefix}-stub`" :data-src="src" :data-poster="poster" :data-active="String(active)" />'
    },
    MediaAssetLibraryDialog: {
      name: 'MediaAssetLibraryDialog',
      props: ['open', 'kind', 'multiple', 'usedIds'],
      emits: ['update:open', 'select', 'select-many'],
      template: '<div v-if="open" data-testid="media-library-stub" :data-kind="kind" :data-multiple="String(multiple)"><button type="button" data-testid="pick-video-asset" @click="$emit(\'select\', { id: \'5698\' })" /></div>'
    }
  }
}

describe('ProductGalleryUploader unified images and showcase video', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    fileUpload.upload.mockReset()
  })

  it('merges showcase video into the main gallery grid, uses My Files wording, and previews video on demand', async () => {
    const wrapper = mount(ProductGalleryUploader, {
      props: {
        modelValue: ['/api/v1/media/5697/content'],
        videoUrl: '',
        productTitle: '《伟大战争：天角落日》'
      },
      global
    })

    expect(wrapper.text()).not.toContain('媒体库')
    expect(wrapper.text()).toContain('我的文件')
    // 顶部标题说明区不渲染任何重复操作按钮，所有上传与「从我的文件选择」入口均内聚在网格方格内
    expect(wrapper.get('h3').element.parentElement?.querySelectorAll('button').length ?? 0).toBe(0)
    expect(wrapper.find('[data-testid="merchant-product-image-add-tile"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="product-gallery-upload-btn"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="product-gallery-library-btn"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="product-video-dropzone"]').exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'MediaAssetLibraryDialog' }).exists()).toBe(false)

    await wrapper.get('[data-testid="product-video-library-btn"]').trigger('click')
    const dialog = wrapper.get('[data-testid="media-library-stub"]')
    expect(dialog.attributes('data-kind')).toBe('VIDEO')
    expect(dialog.attributes('data-multiple')).toBe('false')

    await wrapper.get('[data-testid="pick-video-asset"]').trigger('click')
    expect(wrapper.emitted('update:videoUrl')?.[0]).toEqual(['/api/v1/media/5698/content'])

    await wrapper.setProps({ videoUrl: '/api/v1/media/5698/content' })
    expect(wrapper.find('[data-testid="product-video-preview-card"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="product-video-dropzone"]').exists()).toBe(false)

    await wrapper.get('[data-testid="product-video-open-preview"]').trigger('click')
    expect(wrapper.get('[data-testid="merchant-product-video-stub"]').attributes('data-src'))
      .toBe('/api/v1/media/5698/content')

    await wrapper.get('[data-testid="product-video-remove-btn"]').trigger('click')
    expect(wrapper.emitted('update:videoUrl')?.[1]).toEqual([''])
  })

  it('uploads batches concurrently with max 2 in-flight and preserves selection order when settling out of order', async () => {
    const first = deferred<string>()
    const second = deferred<string>()
    const third = deferred<string>()
    let active = 0
    let peak = 0
    const gates = [first, second, third]
    fileUpload.upload.mockImplementation(async () => {
      const gate = gates.shift()!
      active += 1
      peak = Math.max(peak, active)
      try {
        return await gate.promise
      } finally {
        active -= 1
      }
    })

    const wrapper = mount(ProductGalleryUploader, {
      props: { modelValue: ['/api/v1/media/0/content'] },
      global
    })

    await selectImages(wrapper, [makeImage('1.png'), makeImage('2.png'), makeImage('3.png')])
    expect(fileUpload.upload).toHaveBeenCalledTimes(2)
    expect(active).toBe(2)

    second.resolve('/api/v1/media/2/content')
    await flushPromises()
    expect(fileUpload.upload).toHaveBeenCalledTimes(3)

    third.resolve('/api/v1/media/3/content')
    first.resolve('/api/v1/media/1/content')
    await flushPromises()

    expect(peak).toBe(2)
    expect(wrapper.emitted('update:modelValue')).toEqual([[[
      '/api/v1/media/0/content',
      '/api/v1/media/1/content',
      '/api/v1/media/2/content',
      '/api/v1/media/3/content'
    ]]])
  })

  it('keeps successful uploads in order and surfaces error on partial failure', async () => {
    const first = deferred<string>()
    const second = deferred<string>()
    fileUpload.upload
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)

    const wrapper = mount(ProductGalleryUploader, {
      props: { modelValue: [] },
      global
    })

    await selectImages(wrapper, [makeImage('bad.png'), makeImage('good.png')])
    second.resolve('/api/v1/media/good/content')
    first.reject(new Error('upload failed'))
    await flushPromises()

    expect(wrapper.get('[data-testid="product-gallery-upload-error"]').text()).toBeTruthy()
    expect(wrapper.emitted('update:modelValue')).toEqual([[['/api/v1/media/good/content']]])
  })

  it('hides broken preview images after an error event and falls back to the placeholder icon', async () => {
    const wrapper = mount(ProductGalleryUploader, {
      props: {
        modelValue: ['/api/v1/media/broken/content', '/api/v1/media/ok/content']
      },
      global
    })

    const firstTile = wrapper.get('[data-testid="merchant-product-image-tile-0"]')
    const secondTile = wrapper.get('[data-testid="merchant-product-image-tile-1"]')
    expect(firstTile.find('img').exists()).toBe(true)
    expect(secondTile.find('img').exists()).toBe(true)

    await firstTile.get('img').trigger('error')

    expect(firstTile.find('img').exists()).toBe(false)
    expect(firstTile.find('[data-icon="i-lucide-image-off"]').exists()).toBe(true)
    expect(secondTile.find('img').exists()).toBe(true)
  })
})
