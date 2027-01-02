import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineComponent, h, nextTick } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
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
  return (wrapper.vm as unknown as { $: { exposed: { editor: { value: { commands: Record<string, (...args: unknown[]) => boolean>, getHTML: () => string } } } } }).$.exposed.editor.value
}

function selectAll(wrapper: Awaited<ReturnType<typeof mountEditor>>) {
  exposedEditor(wrapper).commands.selectAll?.()
}

describe('ContentRichTextEditor', () => {
  it('edits disclosure titles directly inline inside <summary> without a detached sub-bar or mid-input snap-back', async () => {
    const wrapper = mount(ContentRichTextEditor, {
      attachTo: document.body,
      props: { modelValue: '<p>Intro</p><p>Selected text</p>', testId: 'body-editor' },
      global
    })
    await nextTick()
    const editor = exposedEditor(wrapper) as unknown as {
      commands: { setTextSelection: (pos: number | { from: number, to: number }) => boolean }
      getHTML: () => string
    }
    editor.commands.setTextSelection({ from: 8, to: 21 })
    await wrapper.get('[data-testid="body-editor-collapse"]').trigger('click')
    await nextTick()

    expect(wrapper.find('.rich-text-editor__subbar').exists()).toBe(false)
    const input = wrapper.get<HTMLInputElement>('details > summary > input[data-testid="body-editor-collapse-title"]')
    expect(document.activeElement).toBe(input.element)

    await input.setValue('')
    expect(input.element.value).toBe('')
    expect(editor.getHTML()).toContain('<summary>点击展开</summary>')
    await input.trigger('blur')
    expect(input.element.value).toBe('点击展开')

    await input.setValue('Chapter 1  Notes')
    expect(editor.getHTML()).toContain('<summary>Chapter 1  Notes</summary>')
    expect((wrapper.get('details').element as HTMLDetailsElement).open).toBe(true)

    // ProseMirror must ignore key events inside the inline <summary> input so Backspace/Arrow keys edit the title natively.
    await input.trigger('keydown', { key: 'Backspace' })
    expect(editor.getHTML()).toContain('<details>')

    // Pressing Enter inside the inline title moves focus into the editable body.
    await input.trigger('keydown', { key: 'Enter' })
    expect(document.activeElement).not.toBe(input.element)

    // Clicking <summary> refocuses the inline title input inside the card header.
    editor.commands.setTextSelection(2)
    await nextTick()
    await wrapper.get('summary').trigger('click')
    expect(document.activeElement).toBe(input.element)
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

  it('toggles underline via the toolbar and keeps StarterKit link openOnClick disabled', async () => {
    const wrapper = await mountEditor('<p>Example</p>')
    const editor = exposedEditor(wrapper) as unknown as {
      extensionManager: { extensions: Array<{ name: string, options: Record<string, unknown> }> }
    }

    const underlineButton = wrapper.get('[data-testid="body-editor-underline"]')
    selectAll(wrapper)
    await underlineButton.trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toBe('<p><u>Example</u></p>')
    expect(underlineButton.attributes('aria-pressed')).toBe('true')

    selectAll(wrapper)
    await underlineButton.trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toBe('<p>Example</p>')
    expect(underlineButton.attributes('aria-pressed')).toBe('false')

    const linkExtension = editor.extensionManager.extensions.find(ext => ext.name === 'link')
    expect(linkExtension?.options).toMatchObject({
      autolink: true,
      linkOnPaste: true,
      openOnClick: false
    })

    selectAll(wrapper)
    await wrapper.get('[data-testid="body-editor-link"]').trigger('click')
    await wrapper.get('[data-testid="body-editor-link-url"]').setValue('https://example.com')
    await wrapper.get('[data-testid="body-editor-link-apply"]').trigger('submit')
    await nextTick()

    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
    try {
      await wrapper.get('a[href="https://example.com"]').trigger('click')
      expect(openSpy).not.toHaveBeenCalled()
    } finally {
      openSpy.mockRestore()
    }

    wrapper.unmount()
  })

  it('filters transactions over maxLength without emitting an invalid value', async () => {
    const wrapper = await mountEditor('<p>12345</p>', 5)
    const editor = exposedEditor(wrapper)

    editor.commands.insertContent?.('6')
    await nextTick()

    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(wrapper.get('[role="alert"]').text()).toContain('5')
  })

  it('allows deletion when content already exceeds maxLength while still blocking growth', async () => {
    const wrapper = await mountEditor('<p>1234567</p>', 5)
    const editor = exposedEditor(wrapper) as unknown as {
      commands: {
        insertContent: (content: string) => boolean
        deleteRange: (range: { from: number, to: number }) => boolean
      }
    }

    editor.commands.insertContent('8')
    await nextTick()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(wrapper.get('[role="alert"]').text()).toContain('5')

    editor.commands.deleteRange({ from: 7, to: 8 })
    await nextTick()
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toBe('<p>123456</p>')

    const emissionsBefore = wrapper.emitted('update:modelValue')?.length ?? 0
    editor.commands.insertContent('9')
    await nextTick()
    expect(wrapper.emitted('update:modelValue')?.length ?? 0).toBe(emissionsBefore)
    expect(wrapper.get('[role="alert"]').text()).toContain('5')
    wrapper.unmount()
  })

  it('does not rescan document text for characterCount on cursor or selection moves', async () => {
    const wrapper = await mountEditor('<p>Hello world</p>')
    const editor = exposedEditor(wrapper) as unknown as {
      commands: { setTextSelection: (pos: number | { from: number, to: number }) => boolean }
      state: { doc: { textBetween: (...args: unknown[]) => string } }
    }
    expect(wrapper.get('[data-testid="body-editor-count"]').text()).toContain('11')

    const textBetweenSpy = vi.spyOn(editor.state.doc, 'textBetween')
    editor.commands.setTextSelection(2)
    editor.commands.setTextSelection(6)
    editor.commands.setTextSelection({ from: 2, to: 8 })
    await nextTick()

    expect(textBetweenSpy).not.toHaveBeenCalled()
    textBetweenSpy.mockRestore()
    wrapper.unmount()
  })

  it('coalesces characterCount refreshes via requestAnimationFrame and cancels pending frames on unmount', async () => {
    const callbacks = new Map<number, FrameRequestCallback>()
    let nextFrameId = 1
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
      const id = nextFrameId++
      callbacks.set(id, cb)
      return id
    })
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id: number) => {
      callbacks.delete(id)
    })

    try {
      const wrapper = await mountEditor('<p>Hi</p>')
      const editor = exposedEditor(wrapper) as unknown as {
        commands: { insertContent: (content: string) => boolean }
        state: { doc: { textBetween: (...args: unknown[]) => string } }
      }
      expect(wrapper.get('[data-testid="body-editor-count"]').text()).toContain('2')

      rafSpy.mockClear()
      cancelSpy.mockClear()
      callbacks.clear()

      editor.commands.insertContent('a')
      editor.commands.insertContent('b')
      // characterCount is deferred to RAF rather than scanning synchronously on each keystroke
      expect(wrapper.get('[data-testid="body-editor-count"]').text()).toContain('2')
      expect(rafSpy).toHaveBeenCalled()

      const textBetweenSpy = vi.spyOn(editor.state.doc, 'textBetween')
      const pending = [...callbacks.entries()]
      callbacks.clear()
      pending.forEach(([, cb]) => cb(16))
      await nextTick()
      // Both edits coalesced into a single document textBetween scan
      expect(textBetweenSpy).toHaveBeenCalledTimes(1)
      expect(wrapper.get('[data-testid="body-editor-count"]').text()).toContain('4')
      textBetweenSpy.mockRestore()

      cancelSpy.mockClear()
      callbacks.clear()
      editor.commands.insertContent('c')
      const scheduledBeforeUnmount = [...callbacks.keys()]
      expect(scheduledBeforeUnmount.length).toBeGreaterThan(0)
      wrapper.unmount()
      expect(cancelSpy).toHaveBeenCalled()
      const cancelledIds = cancelSpy.mock.calls.map(([id]) => id)
      expect(scheduledBeforeUnmount.some(id => cancelledIds.includes(id))).toBe(true)
    } finally {
      rafSpy.mockRestore()
      cancelSpy.mockRestore()
    }
  })

  it('skips duplicate getHTML serialization on parent v-model echo and syncs on external prop changes', async () => {
    const wrapper = await mountEditor('<p>Start</p>')
    const editor = exposedEditor(wrapper) as unknown as {
      commands: { insertContent: (content: string) => boolean }
      getHTML: () => string
    }
    const getHtmlSpy = vi.spyOn(editor, 'getHTML')

    editor.commands.insertContent('!')
    const emitted = wrapper.emitted('update:modelValue')?.at(-1)?.[0]
    expect(typeof emitted).toBe('string')
    expect(getHtmlSpy).toHaveBeenCalledTimes(1)

    await wrapper.setProps({ modelValue: emitted as string })
    expect(getHtmlSpy).toHaveBeenCalledTimes(1)

    await wrapper.setProps({ modelValue: '<p>External replacement</p>' })
    expect(wrapper.get('[data-testid="body-editor-count"]').text()).toContain('20')
    expect(editor.getHTML()).toBe('<p>External replacement</p>')

    getHtmlSpy.mockRestore()
    wrapper.unmount()
  })

  it('keeps images already in the body instead of dropping them on load', async () => {
    const html = '<p>插图前<img src="https://cdn.eqmemory.cn/uploads/a.png" alt="插图">插图后</p>'
    const wrapper = await mountEditor(html)

    expect(exposedEditor(wrapper).getHTML()).toContain('src="https://cdn.eqmemory.cn/uploads/a.png"')
    expect(wrapper.find('[data-testid="body-editor-image"]').exists()).toBe(false)
  })

  it('offers the host picker in preserve mode without enabling work uploads or the personal catalog', async () => {
    const pickImages = vi.fn()
    const wrapper = mount(ContentRichTextEditor, {
      attachTo: document.body,
      props: { modelValue: '<p>开头结尾</p>', testId: 'body-editor', pickImages },
      global
    })
    await nextTick()
    const editor = exposedEditor(wrapper)
    editor.commands.setTextSelection?.(3)
    expect(wrapper.find('[data-testid="body-editor-image-input"]').exists()).toBe(false)
    const button = wrapper.get('[data-testid="body-editor-image"]')
    expect(button.attributes('aria-haspopup')).toBe('dialog')
    await button.trigger('click')
    const insert = pickImages.mock.calls[0]![0]
    insert([])
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    insert([{ id: '9' }, { id: '3' }])
    expect(editor.getHTML()).toMatch(/开头<img src="\/api\/v1\/media\/9\/content"[^>]*><img src="\/api\/v1\/media\/3\/content"[^>]*>结尾/)
    await wrapper.setProps({ disabled: true })
    insert([{ id: '4' }])
    expect(editor.getHTML()).not.toContain('/media/4/content')
    wrapper.unmount()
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
      expect(wrapper.findComponent(LibraryStub).exists()).toBe(false)
      wrapper.unmount()
    })

    it('inserts the picked library images at the cursor, in the order they were picked', async () => {
      const wrapper = await mountWithImages()
      const editor = exposedEditor(wrapper) as unknown as { commands: { setTextSelection: (position: number) => boolean }, getHTML: () => string }
      editor.commands.setTextSelection(3)

      expect(wrapper.findComponent(LibraryStub).exists()).toBe(false)
      await chooseSource(wrapper, 'library')
      const library = wrapper.findComponent(LibraryStub)
      expect(library.props()).toMatchObject({ open: true, kind: 'IMAGE', multiple: true, purpose: 'insert' })

      library.vm.$emit('select-many', [{ id: '8' }, { id: '5' }])
      await nextTick()
      expect(editor.getHTML()).toMatch(/^<p>开头<img src="\/api\/v1\/media\/8\/content"[^>]*><img src="\/api\/v1\/media\/5\/content"[^>]*>结尾<\/p>$/)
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

  it('lazy-loads MentionPicker via defineAsyncComponent without a static import', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'app/components/content/editor/ContentRichTextEditor.vue'),
      'utf8'
    )

    expect(source).not.toMatch(/^\s*import\s+[^\n]*MentionPicker\.vue/m)
    expect(source).toContain('defineAsyncComponent(() => import(\'./MentionPicker.vue\'))')
    expect(source).toContain('v-if="mentionPickerMounted || mentionPanelOpen"')
  })

  it('defers mounting MentionPicker until opened, inserts mentions, and stays synced across close and reopen', async () => {
    const MentionPickerStub = {
      name: 'MentionPicker',
      props: ['open', 'anchor'],
      emits: ['select', 'close'],
      template: '<div data-testid="mention-picker-stub" />'
    }
    const wrapper = mount(ContentRichTextEditor, {
      props: { modelValue: '<p>正文</p>', testId: 'body-editor', mentions: true },
      global: {
        stubs: {
          ...global.stubs,
          MentionPicker: MentionPickerStub
        }
      }
    })
    await nextTick()

    const button = wrapper.get('[data-testid="body-editor-mention"]')
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(wrapper.findComponent(MentionPickerStub).exists()).toBe(false)

    await button.trigger('click')
    await nextTick()

    const picker = wrapper.findComponent(MentionPickerStub)
    expect(picker.exists()).toBe(true)
    expect(picker.props('open')).toBe(true)
    expect(picker.props('anchor')).toBe(button.element)
    expect(button.attributes('aria-expanded')).toBe('true')

    // Closing via outside click / Escape keeps mentionPanelOpen synchronized and latched for reopen.
    picker.vm.$emit('close')
    await nextTick()
    expect(picker.exists()).toBe(true)
    expect(picker.props('open')).toBe(false)
    expect(button.attributes('aria-expanded')).toBe('false')

    await button.trigger('click')
    await nextTick()
    expect(picker.props('open')).toBe(true)
    expect(button.attributes('aria-expanded')).toBe('true')

    // Selecting a user inserts the mention node + trailing space and closes the picker.
    picker.vm.$emit('select', { id: '42', label: '圣刃' })
    await nextTick()

    expect(picker.props('open')).toBe(false)
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(exposedEditor(wrapper).getHTML()).toBe('<p><span data-mention="42">@圣刃</span> 正文</p>')
    wrapper.unmount()
  })

  it('resolves the async MentionPicker on open, closes on Escape and outside click, and reopens cleanly', async () => {
    const wrapper = mount(ContentRichTextEditor, {
      attachTo: document.body,
      props: { modelValue: '<p>正文</p>', testId: 'body-editor', mentions: true },
      global
    })
    await flushPromises()

    expect(document.body.querySelector('[data-testid="mention-picker"]')).toBeNull()

    const button = wrapper.get('[data-testid="body-editor-mention"]')
    await button.trigger('click')

    const searchInput = await vi.waitFor(() => {
      const input = document.body.querySelector<HTMLInputElement>('[data-testid="mention-picker-search"]')
      expect(input).not.toBeNull()
      return input!
    })
    expect(button.attributes('aria-expanded')).toBe('true')

    searchInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await nextTick()

    expect(document.body.querySelector('[data-testid="mention-picker"]')).toBeNull()
    expect(button.attributes('aria-expanded')).toBe('false')

    await button.trigger('click')
    await nextTick()

    expect(document.body.querySelector('[data-testid="mention-picker"]')).not.toBeNull()
    expect(button.attributes('aria-expanded')).toBe('true')

    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await nextTick()

    expect(document.body.querySelector('[data-testid="mention-picker"]')).toBeNull()
    expect(button.attributes('aria-expanded')).toBe('false')
    wrapper.unmount()
  })

  it('in forbid mode hands pasted image files to the parent and strips images from pasted HTML', async () => {
    const wrapper = mount(ContentRichTextEditor, {
      props: { modelValue: '<p>说明</p>', testId: 'body-editor', images: 'forbid' },
      global
    })
    await nextTick()
    const view = (exposedEditor(wrapper) as unknown as {
      view: {
        props: {
          handlePaste: (view: unknown, event: unknown) => boolean
          transformPastedHTML: (html: string) => string
        }
        state: unknown
      }
    }).view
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
