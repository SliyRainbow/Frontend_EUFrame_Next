import { defineComponent, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, expect, it, vi } from 'vitest'
import ModalDialog from '../../../app/components/ui/ModalDialog.vue'
import SkuImagePicker from '../../../app/components/merchant/SkuImagePicker.vue'
import * as safeUrlModule from '../../../app/utils/safeUrl'

const uploadMock = vi.fn()
const useFileUploadMock = vi.fn()

vi.mock('../../../app/composables/ui/useFileUpload', () => ({
  useFileUpload: () => useFileUploadMock()
}))

beforeEach(() => {
  uploadMock.mockReset()
  useFileUploadMock.mockReset()
  useFileUploadMock.mockImplementation(() => {
    const uploading = ref(false)
    return {
      uploading,
      accept: ref('image/*'),
      upload: async (file: File, opts?: { visibility?: 'public' | 'private' }) => {
        uploading.value = true
        try {
          return await uploadMock(file, opts)
        } finally {
          uploading.value = false
        }
      }
    }
  })
})

it('names each gallery choice and indicates the current variant image after reselection', async () => {
  const urls = ['/first.png', '/second.png'] as const
  const wrapper = mount(SkuImagePicker, {
    props: { modelValue: urls[0], galleryUrls: urls },
    global: { stubs: { MediaAssetLibraryDialog: true, Teleport: true, UIcon: true } }
  })
  const open = () => wrapper.get('[data-testid="sku-image-picker"]').trigger('click')
  const image = (index: number) => wrapper.get(`[data-testid="sku-image-picker-gallery-${index}"]`)
  await open()
  expect(image(0).attributes('aria-pressed')).toBe('true')
  expect(image(1).attributes('aria-pressed')).toBe('false')
  expect(image(0).attributes('aria-label')).toContain('1')
  expect(image(1).attributes('aria-label')).toContain('2')
  await image(1).trigger('click')
  expect(wrapper.emitted('update:modelValue')).toEqual([[urls[1]]])
  expect(wrapper.findComponent(ModalDialog).exists()).toBe(false)
  await wrapper.setProps({ modelValue: urls[1] })
  await open()
  expect(image(1).attributes('aria-pressed')).toBe('true')
  wrapper.unmount()
})

it('does not mount MediaAssetLibraryDialog until requested and emits picked asset url', async () => {
  const LibraryStub = {
    name: 'MediaAssetLibraryDialog',
    props: ['open', 'kind', 'purpose'],
    emits: ['update:open', 'select'],
    template: '<button data-testid="sku-library-stub" @click="$emit(\'select\', { id: \'77\' }); $emit(\'update:open\', false)" />'
  }
  const wrapper = mount(SkuImagePicker, {
    props: { modelValue: '', galleryUrls: [] },
    global: { stubs: { MediaAssetLibraryDialog: LibraryStub, Teleport: true, UIcon: true } }
  })

  expect(wrapper.findComponent(LibraryStub).exists()).toBe(false)

  await wrapper.get('[data-testid="sku-image-picker"]').trigger('click')
  expect(wrapper.findComponent(LibraryStub).exists()).toBe(false)

  await wrapper.get('[data-testid="sku-image-picker-library"]').trigger('click')
  const library = wrapper.findComponent(LibraryStub)
  expect(library.exists()).toBe(true)
  expect(library.props()).toMatchObject({ open: true, kind: 'IMAGE', purpose: 'select' })

  await wrapper.get('[data-testid="sku-library-stub"]').trigger('click')
  expect(wrapper.emitted('update:modelValue')).toEqual([['/api/v1/media/77/content']])
  expect(wrapper.findComponent(LibraryStub).exists()).toBe(false)
  wrapper.unmount()
})

it('uploads a local file with public visibility, emits uploading state, and closes on success', async () => {
  let resolveUpload!: (url: string) => void
  uploadMock.mockImplementation(() => new Promise<string>((resolve) => {
    resolveUpload = resolve
  }))

  const wrapper = mount(SkuImagePicker, {
    props: { modelValue: '', galleryUrls: [] },
    global: { stubs: { MediaAssetLibraryDialog: true, Teleport: true, UIcon: true } }
  })

  await wrapper.get('[data-testid="sku-image-picker"]').trigger('click')
  const fileInput = wrapper.get('[data-testid="sku-image-picker-file"]')
  const clickSpy = vi.spyOn(fileInput.element as HTMLInputElement, 'click')
  await wrapper.get('[data-testid="sku-image-picker-upload"]').trigger('click')
  expect(clickSpy).toHaveBeenCalledTimes(1)

  const file = new File(['img'], 'sku.png', { type: 'image/png' })
  Object.defineProperty(fileInput.element, 'files', { value: [file], configurable: true })
  await fileInput.trigger('change')

  expect(uploadMock).toHaveBeenCalledWith(file, { visibility: 'public' })
  expect(wrapper.emitted('uploading-change')).toEqual([[true]])

  resolveUpload('/api/v1/media/99/content')
  await flushPromises()

  expect(wrapper.emitted('uploading-change')).toEqual([[true], [false]])
  expect(wrapper.emitted('update:modelValue')).toEqual([['/api/v1/media/99/content']])
  expect(wrapper.findComponent(ModalDialog).exists()).toBe(false)
  wrapper.unmount()
})

it('shows an error alert when local upload fails and keeps the dialog open', async () => {
  uploadMock.mockRejectedValue(new Error('Upload boom'))

  const wrapper = mount(SkuImagePicker, {
    props: { modelValue: '', galleryUrls: [] },
    global: { stubs: { MediaAssetLibraryDialog: true, Teleport: true, UIcon: true } }
  })

  await wrapper.get('[data-testid="sku-image-picker"]').trigger('click')
  const fileInput = wrapper.get('[data-testid="sku-image-picker-file"]')
  const file = new File(['img'], 'bad.png', { type: 'image/png' })
  Object.defineProperty(fileInput.element, 'files', { value: [file], configurable: true })
  await fileInput.trigger('change')
  await flushPromises()

  expect(wrapper.findComponent(ModalDialog).exists()).toBe(true)
  expect(wrapper.get('[role="alert"]').text()).toContain('Upload boom')
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  expect(wrapper.emitted('uploading-change')).toEqual([[true], [false]])
  wrapper.unmount()
})

it('emits uploading-change(false) if the dialog is closed while an upload is in flight', async () => {
  uploadMock.mockImplementation(() => new Promise<string>(() => {}))

  const wrapper = mount(SkuImagePicker, {
    props: { modelValue: '', galleryUrls: [] },
    global: { stubs: { MediaAssetLibraryDialog: true, Teleport: true, UIcon: true } }
  })

  await wrapper.get('[data-testid="sku-image-picker"]').trigger('click')
  const fileInput = wrapper.get('[data-testid="sku-image-picker-file"]')
  const file = new File(['img'], 'pending.png', { type: 'image/png' })
  Object.defineProperty(fileInput.element, 'files', { value: [file], configurable: true })
  await fileInput.trigger('change')

  expect(wrapper.emitted('uploading-change')).toEqual([[true]])
  wrapper.findComponent(ModalDialog).vm.$emit('close')
  await flushPromises()

  expect(wrapper.findComponent(ModalDialog).exists()).toBe(false)
  expect(wrapper.emitted('uploading-change')).toEqual([[true], [false]])
  wrapper.unmount()
})

it('clears the current SKU image and closes the dialog', async () => {
  const wrapper = mount(SkuImagePicker, {
    props: { modelValue: '/current.png', galleryUrls: ['/current.png'] },
    global: { stubs: { MediaAssetLibraryDialog: true, Teleport: true, UIcon: true } }
  })

  await wrapper.get('[data-testid="sku-image-picker"]').trigger('click')
  await wrapper.get('[data-testid="sku-image-picker-clear"]').trigger('click')

  expect(wrapper.emitted('update:modelValue')).toEqual([['']])
  expect(wrapper.findComponent(ModalDialog).exists()).toBe(false)
  wrapper.unmount()
})

it('mounts zero ModalDialog instances across 50 closed SKU rows and skips gallery URL sanitization until opened', async () => {
  const safeImageUrlSpy = vi.spyOn(safeUrlModule, 'safeImageUrl')
  const Host = defineComponent({
    components: { SkuImagePicker },
    props: {
      galleryUrls: { type: Array as () => string[], required: true }
    },
    setup() {
      const rows = Array.from({ length: 50 }, (_, index) => index)
      return { rows }
    },
    template: `
      <div>
        <SkuImagePicker
          v-for="row in rows"
          :key="row"
          model-value=""
          :gallery-urls="galleryUrls"
          :test-id="'product-sku-image-' + row"
        />
      </div>
    `
  })

  const wrapper = mount(Host, {
    props: { galleryUrls: ['/g1.png', '/g2.png', '/g3.png'] },
    global: { stubs: { MediaAssetLibraryDialog: true, Teleport: true, UIcon: true } }
  })

  expect(wrapper.findAllComponents(ModalDialog)).toHaveLength(0)
  expect(wrapper.findAll('input[type="file"]')).toHaveLength(0)
  expect(useFileUploadMock).not.toHaveBeenCalled()

  // Updating galleryUrls while all 50 rows are closed should trigger zero safeImageUrl calls.
  safeImageUrlSpy.mockClear()
  await wrapper.setProps({ galleryUrls: ['/g1.png', '/g2.png', '/g3.png', '/g4.png'] })
  expect(safeImageUrlSpy).not.toHaveBeenCalled()
  expect(wrapper.findAllComponents(ModalDialog)).toHaveLength(0)

  // Opening a single row mounts exactly one ModalDialog and one file input.
  await wrapper.get('[data-testid="product-sku-image-17"]').trigger('click')
  expect(wrapper.findAllComponents(ModalDialog)).toHaveLength(1)
  expect(wrapper.findAll('input[type="file"]')).toHaveLength(1)
  expect(useFileUploadMock).toHaveBeenCalledTimes(1)
  expect(wrapper.findAll('[data-testid^="product-sku-image-17-gallery-"]')).toHaveLength(4)

  // Closing the modal unmounts it back to zero instances.
  wrapper.findComponent(ModalDialog).vm.$emit('close')
  await flushPromises()
  expect(wrapper.findAllComponents(ModalDialog)).toHaveLength(0)
  expect(wrapper.findAll('input[type="file"]')).toHaveLength(0)

  safeImageUrlSpy.mockRestore()
  wrapper.unmount()
})
