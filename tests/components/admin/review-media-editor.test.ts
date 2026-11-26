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
    expect(wrapper.get('.upload-message').text()).toBe('无法上传附件「tool.exe」：当前上传设置不允许该文件格式')
  })

  it('checks a replacement against the rules of the media it replaces', async () => {
    const wrapper = mountEditor()
    await wrapper.findAll('md-outlined-button').at(-1)!.trigger('click')

    expect(wrapper.get('input[type="file"]').attributes('accept')).toBe('.jpg,.jpeg,.png,.gif,.webp')
    await pick(wrapper, new File(['BM'], 'scan.bmp'))

    expect(createTask).not.toHaveBeenCalled()
    expect(wrapper.get('.upload-message').text()).toBe('「scan.bmp」的格式不支持，这里可以上传 jpg、jpeg、png、gif和webp')
  })

  it('renders explicit headline slots for every attachment role option and collapses long reference lists', async () => {
    const manyImages: ReviewMediaItem[] = Array.from({ length: 9 }, (_, index) => ({
      ...image(),
      id: String(100 + index),
      originalFilename: `page-${index + 1}.png`
    }))
    const wrapper = mount(ReviewMediaEditor, {
      props: { media: manyImages, attachments: [], replacements: [] },
      global: { stubs: { UIcon: { props: ['name'], template: '<span :data-icon="name" />' } } }
    })

    const headlines = wrapper.findAll('[data-testid="review-attachment-role-select"] md-select-option [slot="headline"]').map(node => node.text())
    expect(headlines).toEqual(['普通附件', '来源材料', '下载资源', '宣传材料'])

    expect(wrapper.findAll('.reference-list article')).toHaveLength(6)
    await wrapper.get('.reference-collapse-toggle').trigger('click')
    expect(wrapper.findAll('.reference-list article')).toHaveLength(9)
  })
})
