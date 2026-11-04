import { afterEach, describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import {
  RichTextImage,
  siteImageSrc,
  stripImagesFromHtml,
  transferFiles
} from '../../app/features/content/editor/rich-text-image'

let editor: Editor | null = null

afterEach(() => {
  editor?.destroy()
  editor = null
})

describe('RichTextImage', () => {
  it('keeps legacy inline images through an editor round trip', () => {
    editor = new Editor({
      extensions: [StarterKit, RichTextImage],
      content: '<div><p>插图前<img src="https://cdn.eqmemory.cn/uploads/a.png" alt="插图" width="640">插图后</p></div>'
    })

    const html = editor.getHTML()

    expect(html).toContain('src="https://cdn.eqmemory.cn/uploads/a.png"')
    expect(html).toContain('alt="插图"')
    expect(html).toContain('width="640"')
    expect(html).toMatch(/插图前<img[^>]*>插图后/)
  })

  it('renders images without leaking the referrer to external hosts', () => {
    editor = new Editor({ extensions: [StarterKit, RichTextImage], content: '<p><img src="https://example.com/a.png"></p>' })

    expect(editor.getHTML()).toContain('referrerpolicy="no-referrer"')
  })
})

describe('rich text image helpers', () => {
  it('builds the site image address that the backend registers', () => {
    expect(siteImageSrc('123')).toBe('/api/content/media-assets/123/content')
  })

  it('strips images from pasted HTML but keeps the text', () => {
    expect(stripImagesFromHtml('<p>前<img src="https://example.com/a.png" alt="x">后</p><IMG SRC="b.png">'))
      .toBe('<p>前后</p>')
  })

  it('reads files from a clipboard or drop transfer', () => {
    const file = new File(['x'], 'a.png', { type: 'image/png' })
    expect(transferFiles({ files: [file] } as unknown as DataTransfer)).toEqual([file])
    expect(transferFiles(null)).toEqual([])
  })
})
