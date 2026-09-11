import { mount } from '@vue/test-utils'
import LiteratureReadingHero from '../../../app/components/content/detail/LiteratureReadingHero.vue'
import { createEmptyLiteratureDetail } from '../../../app/features/content/model/literature-detail'

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' } } }

describe('LiteratureReadingHero', () => {
  it('renders a reusable reading header with metadata and Material chips', () => {
    const detail = {
      ...createEmptyLiteratureDetail('1'), title: 'Story', summary: 'Summary', wordCount: 12345, readingMinutes: 42,
      views: '98', likes: '12', tags: ['Fantasy', 'Short story']
    }
    const wrapper = mount(LiteratureReadingHero, { props: { detail }, global })
    expect(wrapper.get('[data-testid="literature-detail-title"]').text()).toBe('Story')
    expect(wrapper.get('[data-testid="literature-detail-summary"]').text()).toBe('Summary')
    expect(wrapper.findAll('md-assist-chip')).toHaveLength(2)
    expect(wrapper.text()).toContain('12,345')
    expect(wrapper.find('[data-testid="content-cover-placeholder"]').exists()).toBe(true)
  })
})
