import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ReviewMediaEditor from '../../../app/components/admin/review/ReviewMediaEditor.vue'
import type { ReviewMediaItem } from '../../../app/features/content/model/content-review'

const createTask = vi.hoisted(() => vi.fn())

vi.mock('../../../app/composables/content/useMediaUpload', () => ({ useMediaUpload: () => ({ createTask }) }))

function image(): ReviewMediaItem {
  return {
    id: '5', role: 'GALLERY_IMAGE', originalFilename: 'cover.png', mediaKind: 'IMAGE', mimeType: 'image/png', byteSize: 10,
    sha256: 'a'.repeat(64), status: 'READY', durationMs: null, previewUrl: '/api/content/media-assets/5/content', caption: null, editable: true
  }
}

function mountEditor() {
  return mount(ReviewMediaEditor, {
    props: { media: [image()], attachments: [], replacements: [] },
    global: { stubs: { UIcon: { props: ['name'], template: '<span :data-icon="name" />' } } }
  })
}

async function pick(wrapper: ReturnType<typeof mountEditor>, file: File) {
  const input = wrapper.get('input[type="file"]')
  Object.defineProperty(input.element, 'files', { configurable: true, value: [file] })
  await input.trigger('change')
  await flushPromises()
}

describe('ReviewMediaEditor uploads', () => {
  beforeEach(() => {
    createTask.mockReset()
    createTask.mockImplementation(() => ({ start: vi.fn(async () => undefined), completion: { assetId: '77' } }))
  })

  it('files an attachment under the category its extension belongs to', async () => {
    const wrapper = mountEditor()
    const buttons = wrapper.findAll('md-outlined-button')
    await buttons[0]!.trigger('click')
    const file = new File(['%PDF-1.7'], 'notes.pdf', { type: 'application/pdf' })

    await pick(wrapper, file)

    expect(createTask).toHaveBeenCalledWith(file, 'DOCUMENT')
    expect(wrapper.emitted('update:attachments')?.[0]?.[0]).toEqual([{ assetId: '77', role: 'ATTACHMENT', caption: 'notes.pdf' }])
  })

  it('offers the extensions attachments may use and refuses anything else', async () => {
    const wrapper = mountEditor()
    await wrapper.findAll('md-outlined-button')[0]!.trigger('click')

    expect(wrapper.get('input[type="file"]').attributes('accept')).toContain('.pdf')
    expect(wrapper.get('input[type="file"]').attributes('accept')).toContain('.zip')
    await pick(wrapper, new File(['MZ'], 'tool.exe'))

    expect(createTask).not.toHaveBeenCalled()
    expect(wrapper.get('.upload-message').text()).toBe('不能把「tool.exe」作为附件上传：格式不在上传设置允许的范围内')
  })

  it('checks a replacement against the rules of the media it replaces', async () => {
    const wrapper = mountEditor()
    await wrapper.findAll('md-outlined-button').at(-1)!.trigger('click')

    expect(wrapper.get('input[type="file"]').attributes('accept')).toBe('.jpg,.jpeg,.png,.gif,.webp')
    await pick(wrapper, new File(['BM'], 'scan.bmp'))

    expect(createTask).not.toHaveBeenCalled()
    expect(wrapper.get('.upload-message').text()).toBe('「scan.bmp」的格式不支持，这里可以上传 jpg、jpeg、png、gif和webp')
  })
})
