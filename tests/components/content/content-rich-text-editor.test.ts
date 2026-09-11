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

  it('keeps the Tiptap component behind the CommonFieldsForm ClientOnly boundary', () => {
    const clientOnly = defineComponent({
      setup(_, { slots }) {
        return () => h('div', { 'data-testid': 'client-only-stub' }, slots.default?.())
      }
    })
    const wrapper = mount(CommonFieldsForm, {
      props: {
        title: '', summary: '', bodyHtml: '<p>Body</p>', coverAssetId: '', tags: [], rating: 'GENERAL', visibility: 'PUBLIC', issues: []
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
