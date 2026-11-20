import { mount } from '@vue/test-utils'
import GalleryCard from '../../../app/components/content/cards/GalleryCard.vue'
import ContentCardTags from '../../../app/components/content/common/ContentCardTags.vue'
import type { GalleryCardData } from '../../../app/types/content'

const data: GalleryCardData = {
  id: '906', title: 'Gallery', summary: 'A collection of illustrations. <img src="invalid">',
  author: 'Artist', ratio: '4:5', thumbHue: 0, views: '12', likes: '3', ago: '', tags: []
}
const NuxtLink = { name: 'NuxtLink', props: ['to'], template: '<a :href="to"><slot /></a>' }
const global = { stubs: { NuxtLink, UIcon: true } }

describe('GalleryCard description', () => {
  it('shows the introduction by default as text and keeps navigation independent', () => {
    const wrapper = mount(GalleryCard, { props: { data }, global, attachTo: document.body })
    expect(wrapper.get('[data-testid="gallery-card-description"]').isVisible()).toBe(true)
    expect(wrapper.get('[data-testid="gallery-card-summary"]').text()).toBe(data.summary)
    expect(wrapper.find('[data-testid="gallery-card-summary"] img').exists()).toBe(false)
    expect(wrapper.get('[data-testid="gallery-card-link"]').attributes('href')).toBe('/gallery/906')
    expect(wrapper.find('a button, button a, a a').exists()).toBe(false)
    expect(wrapper.find('[data-testid="gallery-card-description-toggle"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('puts searchable tags below the introduction and collapses them with Escape', async () => {
    const wrapper = mount(GalleryCard, { props: { data: { ...data, tags: [' C++ & MLP ', '冒险', '日常', '友情', 'C++ & MLP', ' '] } }, global, attachTo: document.body })
    const preview = wrapper.get('[data-testid="gallery-card-description"]')
    expect(preview.getComponent(ContentCardTags).props('tags')).toEqual(['C++ & MLP', '冒险', '日常', '友情'])
    expect(preview.get('[data-testid="gallery-card-summary"]').element.compareDocumentPosition(preview.get('[data-testid="gallery-card-tags"]').element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(preview.getComponent(ContentCardTags).findAllComponents(NuxtLink)[0]!.props('to')).toEqual({ path: '/search', query: { tag: 'C++ & MLP' } })
    const more = preview.get('[data-testid="content-card-tags-more"]')
    await more.trigger('click')
    expect(wrapper.classes()).toContain('is-tags-open')
    expect(preview.get('[data-testid="content-card-tags"]').attributes('data-expanded')).toBe('true')
    await more.trigger('keydown', { key: 'Escape' })
    expect(preview.get('[data-testid="content-card-tags"]').attributes('data-expanded')).toBe('false')
    expect(document.activeElement).toBe(more.element)
    wrapper.unmount()
  })

  it('keeps tags visible without a summary and resets expansion when the work changes', async () => {
    const wrapper = mount(GalleryCard, { props: { data: { ...data, summary: '', tags: ['奇幻', '水彩'] } }, global, attachTo: document.body })
    expect(wrapper.find('[data-testid="gallery-card-summary"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="gallery-card-tags"]').isVisible()).toBe(true)
    await wrapper.get('[data-testid="content-card-tags-more"]').trigger('click')
    await wrapper.setProps({ data: { ...data, id: '908', summary: '', tags: ['新标签'] } })
    expect(wrapper.getComponent(ContentCardTags).props('tags')).toEqual(['新标签'])
    expect(wrapper.classes()).not.toContain('is-tags-open')
    expect(wrapper.get('[data-testid="content-card-tags"]').attributes('data-expanded')).toBe('false')
    wrapper.unmount()
  })

  it('omits an empty introduction and tag area', () => {
    const wrapper = mount(GalleryCard, { props: { data: { ...data, summary: '  ' } }, global })
    expect(wrapper.find('[data-testid="gallery-card-description"]').exists()).toBe(false)
  })
})
