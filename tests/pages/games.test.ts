import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import GamesPage from '../../app/pages/games.vue'

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' } } }

describe('GamesPage', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('renders localized header', () => {
    const wrapper = mount(GamesPage, { global })
    expect(wrapper.get('[data-testid="page-header-title"]').text()).toBe('游戏')
    expect(wrapper.get('[data-testid="page-header-description"]').text()).toContain('好玩的游戏')
  })

  it('does not render generic channel tabs on static games subpage', () => {
    const wrapper = mount(GamesPage, { global })
    expect(wrapper.find('[data-testid="channel-tabs"]').exists()).toBe(false)
  })

  it('renders waterfall with at least 8 visual cards', () => {
    const wrapper = mount(GamesPage, { global })
    expect(wrapper.find('[data-testid="card-waterfall"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="visual-card-title"]').length).toBeGreaterThanOrEqual(8)
  })
})
