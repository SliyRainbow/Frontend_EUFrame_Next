import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import ContentRichTextEditor from '../../../app/components/content/editor/ContentRichTextEditor.vue'
import CommonFieldsForm from '../../../app/components/content/editor/CommonFieldsForm.vue'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' }
  }
}

async function mountEditor(modelValue: string, maxLength = 500_000) {
  const wrapper = mount(ContentRichTextEditor, {
    props: { modelValue, maxLength, testId: 'body-editor' },
    global
  })
  await nextTick()
  return wrapper
}

function exposedEditor(wrapper: Awaited<ReturnType<typeof mountEditor>>) {
  return (wrapper.vm as unknown as { $: { exposed: { editor: { value: { commands: Record<string, (...args: unknown[]) => boolean>; getHTML: () => string } } } } }).$.exposed.editor.value
}

function selectAll(wrapper: Awaited<ReturnType<typeof mountEditor>>) {
  exposedEditor(wrapper).commands.selectAll?.()
}

describe('ContentRichTextEditor', () => {
  it('keeps a newly wrapped whole document active so its disclosure title can be edited', async () => {
    const wrapper = await mountEditor('<p>Selected text</p>')
    selectAll(wrapper)
    await wrapper.get('[data-testid="body-editor-collapse"]').trigger('click')
    const input = wrapper.get('[data-testid="body-editor-collapse-title"]')
    await input.setValue('New title')
    expect(exposedEditor(wrapper).getHTML()).toContain('<summary>New title</summary>')
    wrapper.unmount()
  })

  it('roundtrips supported HTML through the Tiptap document', async () => {
    const html = '<h2>Heading</h2><p>Hello <strong>world</strong> and <u>friends</u>.</p>'
    const wrapper = await mountEditor(html)
    const editor = exposedEditor(wrapper)

    expect(editor.getHTML()).toBe(html)
    expect(wrapper.get('[data-testid="body-editor-count"]').text()).toContain('32')
  })

  it('applies bold, list, and link toolbar commands', async () => {
    const wrapper = await mountEditor('<p>Example</p>')

    selectAll(wrapper)
    await wrapper.get('[data-testid="body-editor-bold"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toContain('<strong>Example</strong>')

    selectAll(wrapper)
    await wrapper.get('[data-testid="body-editor-bullet-list"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toContain('<ul><li><p><strong>Example</strong></p></li></ul>')

    selectAll(wrapper)
    await wrapper.get('[data-testid="body-editor-link"]').trigger('click')
    await wrapper.get('[data-testid="body-editor-link-url"]').setValue('https://example.com')
    await wrapper.get('[data-testid="body-editor-link-apply"]').trigger('submit')
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toContain('href="https://example.com"')
  })

  it('filters transactions over maxLength without emitting an invalid value', async () => {
    const wrapper = await mountEditor('<p>12345</p>', 5)
    const editor = exposedEditor(wrapper)

    editor.commands.insertContent?.('6')
    await nextTick()

    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(wrapper.get('[role="alert"]').text()).toContain('5')
  })

  it('keeps images already in the body instead of dropping them on load', async () => {
    const html = '<p>插图前<img src="https://cdn.eqmemory.cn/uploads/a.png" alt="插图">插图后</p>'
    const wrapper = await mountEditor(html)

    expect(exposedEditor(wrapper).getHTML()).toContain('src="https://cdn.eqmemory.cn/uploads/a.png"')
    expect(wrapper.find('[data-testid="body-editor-image"]').exists()).toBe(false)
  })

  it('offers image upload only in upload mode', async () => {
    const wrapper = mount(ContentRichTextEditor, {
      props: { modelValue: '<p>正文</p>', testId: 'body-editor', images: 'upload' },
      global
    })
    await nextTick()

    expect(wrapper.find('[data-testid="body-editor-image"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="body-editor-image-input"]').attributes('accept')).toBe('.jpg,.jpeg,.png,.gif,.webp')
  })

  describe('image sources', () => {
    const LibraryStub = {
      name: 'MediaAssetLibraryDialog',
      props: { open: Boolean, kind: String, multiple: Boolean, purpose: String },
      emits: ['update:open', 'select-many', 'cancel'],
      template: '<div data-testid="library-stub" />'
    }

    async function mountWithImages() {
      const wrapper = mount(ContentRichTextEditor, {
        attachTo: document.body,
        props: { modelValue: '<p>开头结尾</p>', testId: 'body-editor', images: 'upload' },
        global: { stubs: { ...global.stubs, MediaAssetLibraryDialog: LibraryStub } }
      })
      await nextTick()
      return wrapper
    }

    async function chooseSource(wrapper: Awaited<ReturnType<typeof mountWithImages>>, key: 'upload' | 'library') {
      await wrapper.get('[data-testid="body-editor-image"]').trigger('click')
      await nextTick()
      document.body.querySelector<HTMLElement>(`[data-testid="body-editor-image-item-${key}"]`)!.click()
      await nextTick()
    }

    it('lets the author upload from the device or pick from the media library', async () => {
      const wrapper = await mountWithImages()
      const trigger = wrapper.get('[data-testid="body-editor-image"]')
      expect(trigger.attributes('aria-haspopup')).toBe('menu')

      await trigger.trigger('click')
      await nextTick()
      const labels = [...document.body.querySelectorAll('[role="menuitem"]')].map(item => item.textContent?.trim())
      expect(labels).toEqual(['上传本地图片', '从资源库选择'])
      wrapper.unmount()
    })

    it('opens the file picker for uploads', async () => {
      const wrapper = await mountWithImages()
      const input = wrapper.get<HTMLInputElement>('[data-testid="body-editor-image-input"]').element
      const click = vi.spyOn(input, 'click').mockImplementation(() => undefined)

      await chooseSource(wrapper, 'upload')

      expect(click).toHaveBeenCalledTimes(1)
      expect(wrapper.findComponent(LibraryStub).props('open')).toBe(false)
      wrapper.unmount()
    })

    it('inserts the picked library images at the cursor, in the order they were picked', async () => {
      const wrapper = await mountWithImages()
      const editor = exposedEditor(wrapper) as unknown as { commands: { setTextSelection: (position: number) => boolean }, getHTML: () => string }
      editor.commands.setTextSelection(3)

      await chooseSource(wrapper, 'library')
      const library = wrapper.findComponent(LibraryStub)
      expect(library.props()).toMatchObject({ open: true, kind: 'IMAGE', multiple: true, purpose: 'insert' })

      library.vm.$emit('select-many', [{ id: '8' }, { id: '5' }])
      await nextTick()
      expect(editor.getHTML()).toMatch(/^<p>开头<img src="\/api\/content\/media-assets\/8\/content"[^>]*><img src="\/api\/content\/media-assets\/5\/content"[^>]*>结尾<\/p>$/)
      wrapper.unmount()
    })
  })

  it('anchors the mention picker to its toolbar button so it is not clipped by the toolbar', async () => {
    const wrapper = mount(ContentRichTextEditor, {
      props: { modelValue: '<p>正文</p>', testId: 'body-editor', mentions: true },
      global: {
        stubs: {
          ...global.stubs,
          MentionPicker: { name: 'MentionPicker', props: ['open', 'anchor'], template: '<div />' }
        }
      }
    })
    await nextTick()

    const button = wrapper.get('[data-testid="body-editor-mention"]')
    await button.trigger('click')

    const picker = wrapper.findComponent({ name: 'MentionPicker' })
    expect(picker.props('open')).toBe(true)
    expect(picker.props('anchor')).toBe(button.element)
  })

  it('in forbid mode hands pasted image files to the parent and strips images from pasted HTML', async () => {
    const wrapper = mount(ContentRichTextEditor, {
      props: { modelValue: '<p>说明</p>', testId: 'body-editor', images: 'forbid' },
      global
    })
    await nextTick()
    const view = (exposedEditor(wrapper) as unknown as { view: { props: {
      handlePaste: (view: unknown, event: unknown) => boolean
      transformPastedHTML: (html: string) => string
    }, state: unknown } }).view
    const file = new File(['x'], 'a.png', { type: 'image/png' })

    const handled = view.props.handlePaste(view, { clipboardData: { files: [file] } })

    expect(handled).toBe(true)
    expect(wrapper.emitted('image-files')?.[0]).toEqual([[file]])
    expect(view.props.transformPastedHTML('<p>文字<img src="https://example.com/a.png">更多</p>')).toBe('<p>文字更多</p>')
    expect(wrapper.find('[data-testid="body-editor-image"]').exists()).toBe(false)
  })

  it('keeps the Tiptap component behind the CommonFieldsForm ClientOnly boundary', () => {
    const clientOnly = defineComponent({
      setup(_, { slots }) {
        return () => h('div', { 'data-testid': 'client-only-stub' }, slots.default?.())
      }
    })
    const wrapper = mount(CommonFieldsForm, {
      props: {
        type: 'VIDEO', taxonomyTermIds: [], title: '', summary: '', bodyHtml: '<p>Body</p>', coverAssetId: '', tags: [], rating: 'GENERAL', visibility: 'PUBLIC', issues: []
      },
      global: {
        stubs: {
          ...global.stubs,
          ClientOnly: clientOnly,
          UMdSelect: true,
          MediaAssetField: true
        }
      }
    })

    expect(wrapper.get('[data-testid="client-only-stub"]').findComponent(ContentRichTextEditor).exists()).toBe(true)
  })
})
