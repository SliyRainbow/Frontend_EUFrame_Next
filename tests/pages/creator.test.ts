import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { resetNuxtImportMocks, setMockRoute } from '#imports'

const editorStub = {
  props: ['initialDraft'],
  emits: ['saved', 'submitted'],
  template: '<div data-testid="stub-editor"><button data-testid="stub-save" @click="$emit(\'saved\', \'77\')">save</button></div>'
}

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    ContentEditorShell: editorStub
  }
}

describe('creator pages', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('uses UMdSelect for all work filters without native selects', () => {
    const source = readFileSync(resolve(process.cwd(), 'app/pages/creator/content/index.vue'), 'utf8')
    expect(source.match(/<UMdSelect\b/g)).toHaveLength(3)
    expect(source).not.toMatch(/<select\b/i)
    expect(source).not.toContain('HTMLSelectElement')
  })

  it('selects VIDEO on the new page and opens the editor', async () => {
    const { default: CreatorNewPage } = await import('../../app/pages/creator/new.vue')
    const wrapper = mount(CreatorNewPage, { global })

    expect(wrapper.find('[data-testid="creator-type-picker"]').exists()).toBe(true)
    await wrapper.get('[data-testid="creator-type-video"]').trigger('click')
    setMockRoute({ path: '/creator/new', query: { type: 'VIDEO' } })
    await nextTick()
    await flushPromises()

    expect(wrapper.find('[data-testid="stub-editor"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="creator-type-picker"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="creator-change-type"]').exists()).toBe(false)
  })

  it('switches the editor draft when the route query changes', async () => {
    setMockRoute({ path: '/creator/new', query: { type: 'VIDEO' } })
    const { default: CreatorNewPage } = await import('../../app/pages/creator/new.vue')
    const wrapper = mount(CreatorNewPage, { global })
    await flushPromises()

    expect(wrapper.getComponent(editorStub).props('initialDraft').type).toBe('VIDEO')
    setMockRoute({ query: { type: 'MUSIC' } })
    await nextTick()
    await flushPromises()
    expect(wrapper.getComponent(editorStub).props('initialDraft').type).toBe('MUSIC')
  })

  it('offers every open content type plus forum topics and opens a GALLERY draft', async () => {
    const { useRouter } = await import('#imports')
    const { default: CreatorNewPage } = await import('../../app/pages/creator/new.vue')
    const wrapper = mount(CreatorNewPage, { global })

    expect(wrapper.findAll('[data-testid^="creator-type-"]').map(card => card.attributes('data-testid')))
      .toEqual(['creator-type-picker', 'creator-type-video', 'creator-type-music', 'creator-type-literature', 'creator-type-gallery', 'creator-type-game', 'creator-type-forum'])
    await wrapper.get('[data-testid="creator-type-gallery"]').trigger('click')
    expect(useRouter().push).toHaveBeenCalledWith({ path: '/creator/new', query: { type: 'GALLERY' } })

    setMockRoute({ path: '/creator/new', query: { type: 'GALLERY' } })
    await nextTick()
    await flushPromises()
    expect(wrapper.getComponent(editorStub).props('initialDraft').type).toBe('GALLERY')
  })

  it('ignores a content type without an editor', async () => {
    setMockRoute({ path: '/creator/new', query: { type: 'PODCAST' } })
    const { default: CreatorNewPage } = await import('../../app/pages/creator/new.vue')
    const wrapper = mount(CreatorNewPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="creator-type-picker"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="stub-editor"]').exists()).toBe(false)
  })

  it('selects MUSIC and routes to the persisted editor after save', async () => {
    const { useRouter } = await import('#imports')
    const { default: CreatorNewPage } = await import('../../app/pages/creator/new.vue')
    const wrapper = mount(CreatorNewPage, { global })

    await wrapper.get('[data-testid="creator-type-music"]').trigger('click')
    setMockRoute({ path: '/creator/new', query: { type: 'MUSIC' } })
    await nextTick()
    await wrapper.get('[data-testid="stub-save"]').trigger('click')
    await flushPromises()

    expect(useRouter().replace).toHaveBeenCalledWith('/creator/77')
  })
})
