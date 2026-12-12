import { mount } from '@vue/test-utils'
import ContentDescription from '../../../app/components/content/detail/ContentDescription.vue'
import RichTextContent from '../../../app/components/shared/RichTextContent.vue'

const global = { stubs: { RichTextContent: true } }

describe('ContentDescription', () => {
  it('preserves the full work description and metadata without a separate short introduction', () => {
    const html = '<p>Author notes and <a href="https://example.com">copyright</a>.</p><img src="/cover.jpg">'
    const wrapper = mount(ContentDescription, {
      props: { testIdPrefix: 'video-detail', html },
      slots: { default: '<nav data-testid="tags">Art</nav>' }, global
    })
    expect(wrapper.find('[data-testid="video-detail-intro"]').exists()).toBe(false)
    expect(wrapper.getComponent(RichTextContent).props('html')).toBe(html)
    expect(wrapper.get('[data-testid="video-detail-description"]').element.lastElementChild?.getAttribute('data-testid')).toBe('tags')
  })

  it('omits an empty description and renders pending and empty states when requested', async () => {
    const wrapper = mount(ContentDescription, { props: { testIdPrefix: 'music-detail', html: '' }, global })
    expect(wrapper.find('section').exists()).toBe(false)
    await wrapper.setProps({ loading: true })
    expect(wrapper.find('[data-testid="music-detail-description-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="music-detail-intro-skeleton"]').exists()).toBe(false)
    await wrapper.setProps({ loading: false, emptyText: 'No description' })
    expect(wrapper.text()).toBe('No description')
  })
})
