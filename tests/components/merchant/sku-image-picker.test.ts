import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import SkuImagePicker from '../../../app/components/merchant/SkuImagePicker.vue'

vi.mock('../../../app/composables/ui/useFileUpload', async () => {
  const { ref } = await import('vue')
  return { useFileUpload: () => ({ uploading: ref(false), accept: ref('image/*') }) }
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
