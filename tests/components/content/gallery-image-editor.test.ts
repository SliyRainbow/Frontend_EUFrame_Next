import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import GalleryImageEditor from '../../../app/components/content/editor/GalleryImageEditor.vue'
import { createGalleryImage, type GalleryImageDraft } from '../../../app/features/content/model/draft'
import type { UseGalleryImageUploadsOptions } from '../../../app/composables/content/useGalleryImageUploads'

const uploads = vi.hoisted(() => ({
  add: vi.fn(),
  retry: vi.fn(),
  dismiss: vi.fn(),
  clearRejection: vi.fn(),
  options: null as UseGalleryImageUploadsOptions | null
}))

vi.mock('../../../app/composables/content/useGalleryImageUploads', async () => {
  const { ref } = await import('vue')
  return {
    useGalleryImageUploads: (options: UseGalleryImageUploadsOptions) => {
      uploads.options = options
      return {
        pending: ref([]),
        rejection: ref(null),
        add: uploads.add,
        retry: uploads.retry,
        dismiss: uploads.dismiss,
        clearRejection: uploads.clearRejection,
        previewFor: () => undefined
      }
    }
  }
})

const LibraryStub = {
  name: 'MediaAssetLibraryDialog',
  props: { open: Boolean, kind: String, multiple: Boolean, purpose: String, max: Number, usedIds: Array },
  emits: ['update:open', 'select-many'],
  template: '<div data-testid="library" />'
}

function images(...assetIds: string[]): GalleryImageDraft[] {
  return assetIds.map(createGalleryImage)
}

function mountEditor(props: Partial<{ images: GalleryImageDraft[], coverAssetId: string, issues: { path: string, code: 'required' }[] }> = {}) {
  return mount(GalleryImageEditor, {
    props: { images: images('101', '102', '103'), layout: 'MASONRY', coverAssetId: '', issues: [], ...props },
    global: {
      stubs: {
        UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
        MediaAssetLibraryDialog: LibraryStub
      }
    }
  })
}

function lastImages(wrapper: ReturnType<typeof mountEditor>): string[] {
  const emitted = wrapper.emitted('update:images')
  return (emitted?.at(-1)?.[0] as GalleryImageDraft[]).map(image => image.assetId)
}

describe('GalleryImageEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    uploads.options = null
  })

  it('shows every image from the site media endpoint in order', () => {
    const wrapper = mountEditor()

    expect(wrapper.findAll('[data-testid^="gallery-image-"] img').map(image => image.attributes('src'))).toEqual([
      '/api/v1/media/101/content',
      '/api/v1/media/102/content',
      '/api/v1/media/103/content'
    ])
    expect(wrapper.get('[data-testid="gallery-image-count"]').text()).toContain('3')
  })

  it('reorders, sets the cover and clears it when the cover image is removed', async () => {
    const wrapper = mountEditor({ coverAssetId: '102' })

    await wrapper.get('[data-testid="gallery-image-0"]').findAll('button').find(button => button.attributes('aria-label') === '后移')!.trigger('click')
    expect(lastImages(wrapper)).toEqual(['102', '101', '103'])

    await wrapper.get('[data-testid="gallery-image-set-cover-2"]').trigger('click')
    expect(wrapper.emitted('update:coverAssetId')?.at(-1)).toEqual(['103'])

    await wrapper.setProps({ images: images('102', '101', '103'), coverAssetId: '102' })
    await wrapper.get('[data-testid="gallery-image-remove-0"]').trigger('click')
    expect(lastImages(wrapper)).toEqual(['101', '103'])
    expect(wrapper.emitted('update:coverAssetId')?.at(-1)).toEqual([''])
  })

  it('appends uploads delivered in the same tick without losing any of them', () => {
    const wrapper = mountEditor({ images: images('101') })

    uploads.options!.onUploaded(['201'])
    uploads.options!.onUploaded(['202', '203'])

    expect(lastImages(wrapper)).toEqual(['101', '201', '202', '203'])
    expect(uploads.options!.remaining()).toBe(196)
  })

  async function openLibrary(wrapper: ReturnType<typeof mountEditor>) {
    expect(wrapper.findComponent(LibraryStub).exists()).toBe(false)
    const button = wrapper.findAll('button').find(item => item.text().includes('从资源库选择'))
    expect(button).toBeTruthy()
    await button!.trigger('click')
    return wrapper.findComponent(LibraryStub)
  }

  it('opens the library for several images, limited to the remaining slots and marking those already added', async () => {
    const wrapper = mountEditor({ images: images('101', '102') })
    const library = await openLibrary(wrapper)

    expect(library.props()).toMatchObject({ open: true, kind: 'IMAGE', multiple: true, purpose: 'add', max: 198, usedIds: ['101', '102'] })
  })

  it('appends library picks in the order chosen and skips images already in the gallery', async () => {
    const wrapper = mountEditor({ images: images('101') })
    const library = await openLibrary(wrapper)

    library.vm.$emit('select-many', [{ id: '207' }, { id: '205' }])
    expect(lastImages(wrapper)).toEqual(['101', '207', '205'])

    await wrapper.setProps({ images: images('101', '207', '205') })
    library.vm.$emit('select-many', [{ id: '101' }, { id: '209' }])
    await wrapper.vm.$nextTick()
    expect(lastImages(wrapper)).toEqual(['101', '207', '205', '209'])
    expect(wrapper.get('[data-testid="gallery-notice"]').text()).toContain('已跳过图集里已有的图片')
  })

  it('stops at the gallery limit when uploads took slots while the library was open', async () => {
    const full = Array.from({ length: 199 }, (_, index) => String(1000 + index))
    const wrapper = mountEditor({ images: images(...full) })
    const library = await openLibrary(wrapper)

    library.vm.$emit('select-many', [{ id: '1' }, { id: '2' }, { id: '3' }])
    await wrapper.vm.$nextTick()
    expect(lastImages(wrapper).slice(-1)).toEqual(['1'])
    expect(lastImages(wrapper)).toHaveLength(200)
    expect(wrapper.get('[data-testid="gallery-notice"]').text()).toContain('2')
  })

  it('takes image files redirected from the description and says why', async () => {
    const wrapper = mountEditor()
    const files = [new File(['x'], 'a.png', { type: 'image/png' })]

    ;(wrapper.vm as unknown as { addFiles: (files: File[], source: 'description') => void }).addFiles(files, 'description')
    await wrapper.vm.$nextTick()

    expect(uploads.add).toHaveBeenCalledWith(files)
    expect(wrapper.get('[data-testid="gallery-notice"]').text()).toContain('作品说明里不能插图')
  })

  it('switches the layout and edits the selected image details', async () => {
    const wrapper = mountEditor()

    await wrapper.get('[data-testid="gallery-layout-grid"]').trigger('click')
    expect(wrapper.emitted('update:layout')?.at(-1)).toEqual(['GRID'])

    await wrapper.get('[data-testid="gallery-image-1"] button').trigger('click')
    await wrapper.get('[data-testid="gallery-image-caption"]').setValue('第二张的说明')
    const updated = wrapper.emitted('update:images')?.at(-1)?.[0] as GalleryImageDraft[]
    expect(updated[1]).toMatchObject({ assetId: '102', caption: '第二张的说明' })
  })

  it('shows the submit issue for an empty gallery', () => {
    const wrapper = mountEditor({ images: [], issues: [{ path: 'gallery.images', code: 'required' }] })

    expect(wrapper.find('[data-testid="gallery-drop-zone"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="gallery-images-issue"]').text()).toContain('至少添加一张图片')
  })
})
