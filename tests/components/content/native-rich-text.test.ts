import { mount } from '@vue/test-utils'
import RichTextContent from '../../../app/components/common/RichTextContent.vue'

describe('native reading disclosures', () => {
  it('applies the same display policy to a comment passed directly to the renderer', () => {
    const markup = '<p class="old-layout" data-editor="old"><span data-mention="12">@作者</span> [g=经典/qiang.gif]</p>'
    const wrapper = mount(RichTextContent, { props: { html: markup, variant: 'comment' } })
    expect(wrapper.get('a').attributes('href')).toBe('/user/12')
    expect(wrapper.get('img').attributes('data-smiley')).toBe('经典')
    expect(wrapper.find('.old-layout, [data-editor]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('keeps collapsible content native and toggles spoiler text by pointer and keyboard', async () => {
    const wrapper = mount(RichTextContent, { props: { html: '<details><summary>Notes</summary><div data-details-body=""><p>Explanation</p></div></details><p>Ending: <span data-spoiler="">Twist</span>.</p>' } })
    expect(wrapper.get('details').attributes('open')).toBeUndefined()
    expect(wrapper.get('summary').text()).toBe('Notes')
    const spoiler = wrapper.get('[data-spoiler]')
    expect(spoiler.attributes('aria-expanded')).toBe('false')
    await spoiler.trigger('click')
    expect(spoiler.attributes('aria-expanded')).toBe('true')
    await spoiler.trigger('keydown', { key: 'Enter' })
    expect(spoiler.attributes('aria-expanded')).toBe('false')
    await spoiler.trigger('keydown', { key: ' ' })
    expect(spoiler.attributes('data-revealed')).toBeDefined()
    wrapper.unmount()
  })

  it('does not carry revealed state into a changed body or publish spoilers in a plain preview', async () => {
    const wrapper = mount(RichTextContent, { props: { html: '<p>Read <span data-spoiler="">First</span></p>' } })
    await wrapper.get('[data-spoiler]').trigger('click')
    await wrapper.setProps({ html: '<p>Read <span data-spoiler="">Second</span></p>' })
    expect(wrapper.get('[data-spoiler]').attributes('aria-expanded')).toBe('false')
    await wrapper.setProps({ plain: true })
    expect(wrapper.text()).toBe('Read')
    wrapper.unmount()
  })
})
