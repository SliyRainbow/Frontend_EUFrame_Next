import { flushPromises, mount } from '@vue/test-utils'
import { createContentDraft } from '../../../app/features/content/model/content-draft'
import ContentEditorShell from '../../../app/components/content/editor/ContentEditorShell.vue'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    UMdSelect: { props: ['modelValue', 'options', 'label'], template: '<button type="button" role="combobox">{{ label }}</button>' },
    ClientOnly: { template: '<div><slot /></div>' },
    ContentRichTextEditor: { props: ['modelValue'], template: '<textarea :value="modelValue" />' },
    MediaAssetField: {
      props: ['modelValue', 'testId'],
      emits: ['update:modelValue'],
      template: '<div :data-testid="testId"><button data-testid="media-asset-library" @click="$emit(\'update:modelValue\', \'123456789012345678\')">library</button></div>'
    }
  }
}

describe('ContentEditorShell', () => {
  it('builds and saves a VIDEO draft from the primary editor interactions', async () => {
    const createArticle = vi.fn(async payload => ({ articleId: '81', version: 0, replayed: false, payload }))
    const wrapper = mount(ContentEditorShell, {
      props: {
        initialDraft: createContentDraft('VIDEO'),
        serviceOverrides: { createArticle, uuidFactory: () => 'video-key' }
      },
      global
    })

    await wrapper.get('[data-testid="content-title-input"]').setValue('Launch video')
    await wrapper.get('[data-testid="video-empty-add"]').trigger('click')
    await wrapper.get('[data-testid="video-episode-0"] input').setValue('Opening')
    await wrapper.get('[data-testid="video-asset-0"] [data-testid="media-asset-library"]').trigger('click')
    await wrapper.get('[data-testid="editor-save"]').trigger('click')
    await flushPromises()

    expect(createArticle).toHaveBeenCalledWith(expect.objectContaining({
      type: 'VIDEO',
      title: 'Launch video',
      video: { episodes: [expect.objectContaining({ title: 'Opening', videoAssetId: '123456789012345678' })] }
    }), 'video-key', expect.any(Object))
    expect(wrapper.emitted('saved')?.[0]).toEqual(['81'])
  })

  it('shows validation feedback and does not submit an empty MUSIC work', async () => {
    const createArticle = vi.fn()
    const wrapper = mount(ContentEditorShell, {
      props: { initialDraft: createContentDraft('MUSIC'), serviceOverrides: { createArticle } },
      global
    })

    await wrapper.get('[data-testid="editor-submit"]').trigger('click')
    await flushPromises()

    expect(createArticle).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="editor-error"]').text()).toContain('请检查必填项')
    expect(wrapper.find('[data-testid="music-empty-add"]').exists()).toBe(true)
  })
})
