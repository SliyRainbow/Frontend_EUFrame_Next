import { mount } from '@vue/test-utils'
import ArticleRichText from '../../../app/components/content/detail/ArticleRichText.vue'

describe('native reading disclosures', () => {
  it('keeps collapsible content native and toggles spoiler text by pointer and keyboard', async () => {
    const wrapper = mount(ArticleRichText, { props: { html: '<details><summary>Notes</summary><div data-details-body=""><p>Explanation</p></div></details><p>Ending: <span data-spoiler="">Twist</span>.</p>' } })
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
    const wrapper = mount(ArticleRichText, { props: { html: '<p>Read <span data-spoiler="">First</span></p>' } })
    await wrapper.get('[data-spoiler]').trigger('click')
    await wrapper.setProps({ html: '<p>Read <span data-spoiler="">Second</span></p>' })
    expect(wrapper.get('[data-spoiler]').attributes('aria-expanded')).toBe('false')
    await wrapper.setProps({ plain: true })
    expect(wrapper.text()).toBe('Read')
    wrapper.unmount()
  })
})
