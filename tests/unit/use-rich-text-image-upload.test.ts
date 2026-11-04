import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, shallowRef, type EffectScope } from 'vue'
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { RichTextImage } from '../../app/features/content/editor/rich-text-image'
import { createFakeMediaUpload, settleUploads } from '../fixtures/fake-media-upload'
import { defaultPublicSettings, normalizePublicSettings, useSiteSettings } from '../../app/composables/system/useSiteSettings'

const fake = vi.hoisted(() => ({ current: null as ReturnType<typeof import('../fixtures/fake-media-upload')['createFakeMediaUpload']> | null }))

vi.mock('../../app/composables/content/useMediaUpload', () => ({
  useMediaUpload: () => fake.current!.handle
}))

vi.mock('../../app/runtime/media-upload-slots.client', () => ({
  batchUploadSlots: { run: <T>(task: () => Promise<T>) => task() }
}))

const { useRichTextImageUpload } = await import('../../app/composables/content/useRichTextImageUpload')

describe('useRichTextImageUpload', () => {
  let scope: EffectScope
  let editor: Editor

  beforeEach(() => {
    fake.current = createFakeMediaUpload()
    scope = effectScope()
    editor = new Editor({ extensions: [StarterKit, RichTextImage], content: '<p>开头结尾</p>' })
  })

  afterEach(() => {
    scope.stop()
    editor.destroy()
    useSiteSettings().settings.value = defaultPublicSettings()
  })

  function setup() {
    return scope.run(() => useRichTextImageUpload(shallowRef(editor)))!
  }

  it('inserts the uploaded image where it was requested even after the text around it changed', async () => {
    const images = setup()
    const betweenWords = 3 // 「开头」之后
    images.add([new File(['x'], 'a.png', { type: 'image/png' })], betweenWords)
    await settleUploads()

    editor.commands.insertContentAt(1, '新')
    fake.current!.created[0]!.complete('77')
    await settleUploads()

    expect(editor.getHTML()).toMatch(/^<p>新开头<img src="\/api\/content\/media-assets\/77\/content"[^>]*>结尾<\/p>$/)
    expect(images.pending.value).toEqual([])
  })

  it('leaves the cursor where the author is typing when a background upload lands', async () => {
    const images = setup()
    images.add([new File(['x'], 'a.png', { type: 'image/png' })], 3)
    await settleUploads()
    editor.commands.setTextSelection(5) // 「结尾」之后

    fake.current!.created[0]!.complete('77')
    await settleUploads()

    expect(editor.getHTML()).toContain('开头<img')
    expect(editor.state.selection.from).toBe(6)
  })

  it('does not put anything into the body while an upload is running or after it failed', async () => {
    const images = setup()
    images.add([new File(['x'], 'a.png', { type: 'image/png' })], 3)
    await settleUploads()
    expect(editor.getHTML()).toBe('<p>开头结尾</p>')

    fake.current!.created[0]!.fail()
    await settleUploads()

    expect(editor.getHTML()).toBe('<p>开头结尾</p>')
    expect(images.pending.value).toEqual([expect.objectContaining({ fileName: 'a.png', failed: true })])
  })

  it('reports files that are not images instead of uploading them', () => {
    const images = setup()

    images.add([new File(['x'], 'notes.txt', { type: 'text/plain' })], 1)

    expect(fake.current!.created).toEqual([])
    expect(images.unsupported.value).toEqual(['notes.txt'])
  })

  it('leaves out images larger than the upload settings allow', () => {
    useSiteSettings().settings.value = normalizePublicSettings({ upload: { image: { extensions: ['png'], maxBytes: 4 } } })
    const images = setup()

    images.add([new File(['x'], 'small.png', { type: 'image/png' }), new File(['too large'], 'large.png', { type: 'image/png' })], 1)

    expect(fake.current!.created.map(task => task.file.name)).toEqual(['small.png'])
    expect(images.unsupported.value).toEqual(['large.png'])
  })
})
