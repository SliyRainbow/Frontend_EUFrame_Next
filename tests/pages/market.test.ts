import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import MarketPage from '../../app/pages/market.vue'

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' } } }

describe('MarketPage', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('renders localized header', () => {
    const wrapper = mount(MarketPage, { global })
    expect(wrapper.get('[data-testid="page-header-title"]').text()).toBe('周边商城')
  })

  it('renders default tabs plus 上新 and 促销', () => {
    const wrapper = mount(MarketPage, { global })
    expect(wrapper.get('[data-testid="channel-tab-new"]').text()).toContain('上新')
    expect(wrapper.get('[data-testid="channel-tab-sale"]').text()).toContain('促销')
  })

  it('renders product grid with at least 8 product cards', () => {
    const wrapper = mount(MarketPage, { global })
    expect(wrapper.get('[data-testid="card-list"]').classes()).toEqual(
      expect.arrayContaining(['grid', 'grid-cols-1', 'sm:grid-cols-2', 'lg:grid-cols-3', 'xl:grid-cols-4'])
    )
    expect(wrapper.findAll('[data-testid="product-card-name"]').length).toBeGreaterThanOrEqual(8)
  })
})
