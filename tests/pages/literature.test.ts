import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import LiteraturePage from '../../app/pages/literature.vue'

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' } } }

describe('LiteraturePage', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('renders localized header', () => {
    const wrapper = mount(LiteraturePage, { global })
    expect(wrapper.get('[data-testid="page-header-title"]').text()).toBe('文学')
    expect(wrapper.get('[data-testid="page-header-description"]').text()).toContain('短篇')
  })

  it('renders a compact bookshelf grid with around 6 books per desktop row', () => {
    const wrapper = mount(LiteraturePage, { global })
    const grid = wrapper.get('[data-testid="literature-book-grid"]')
    expect(grid.classes()).toEqual(expect.arrayContaining(['grid', 'grid-cols-2', 'sm:grid-cols-3', 'md:grid-cols-4', 'lg:grid-cols-6']))
    expect(wrapper.findAll('[data-testid="reading-card-title"]').length).toBeGreaterThanOrEqual(6)
  })

  it('does not render the generic channel tabs in the bookshelf page', () => {
    const wrapper = mount(LiteraturePage, { global })
    expect(wrapper.html().toLowerCase()).not.toContain('channeltabs')
  })
})
