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

  it('does not ship fabricated products before commerce is implemented', () => {
    const wrapper = mount(MarketPage, { global })
    expect(wrapper.get('[data-testid="empty-state"]').text()).toContain('建设中')
    expect(wrapper.find('[data-testid="product-card-name"]').exists()).toBe(false)
  })
})
