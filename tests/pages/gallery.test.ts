import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import GalleryPage from '../../app/pages/gallery.vue'

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' } } }

describe('GalleryPage', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('renders localized header', () => {
    const wrapper = mount(GalleryPage, { global })
    expect(wrapper.get('[data-testid="page-header-title"]').text()).toBe('图库')
    expect(wrapper.get('[data-testid="page-header-description"]').text()).toContain('一图胜千言')
  })

  it('does not render generic channel tabs on static gallery subpage', () => {
    const wrapper = mount(GalleryPage, { global })
    expect(wrapper.find('[data-testid="channel-tabs"]').exists()).toBe(false)
  })

  it('renders waterfall with at least 8 visual cards', () => {
    const wrapper = mount(GalleryPage, { global })
    expect(wrapper.find('[data-testid="card-waterfall"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="visual-card-title"]').length).toBeGreaterThanOrEqual(8)
  })
})
