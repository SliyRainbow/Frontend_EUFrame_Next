import { mount } from '@vue/test-utils'
import GameDetailHero from '../../../app/components/content/detail/GameDetailHero.vue'
import GamePackagePanel from '../../../app/components/content/detail/GamePackagePanel.vue'
import { createEmptyGameDetail } from '../../../app/features/content/model/game-detail'

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' } } }

describe('game detail components', () => {
  it('renders the game hero title, view/like meta and Material chips', () => {
    const detail = { ...createEmptyGameDetail('1'), title: 'Game', summary: 'Summary', views: '98', likes: '12', tags: ['Adventure', 'Indie'] }
    const wrapper = mount(GameDetailHero, { props: { detail }, global })
    expect(wrapper.get('[data-testid="game-detail-title"]').text()).toBe('Game')
    expect(wrapper.get('[data-testid="game-detail-summary"]').text()).toBe('Summary')
    expect(wrapper.findAll('md-assist-chip')).toHaveLength(2)
    expect(wrapper.text()).toContain('98')
    expect(wrapper.text()).toContain('12')
    expect(wrapper.find('[data-testid="content-cover-placeholder"]').exists()).toBe(true)
  })

  it('renders packages and emits the selected package from a Material button', async () => {
    const item = { id: 'p1', platform: 'WINDOWS', architecture: 'X64', versionName: '1.0', url: 'https://cdn.example.com/game.zip', mimeType: 'application/zip', byteSize: 1048576, fileName: 'game.zip' }
    const wrapper = mount(GamePackagePanel, { props: { packages: [item] }, global })
    expect(wrapper.findAll('[data-testid="game-package-item"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="game-package-item"]').text()).toContain('Windows')
    expect(wrapper.get('[data-testid="game-package-download"]').element.tagName).toBe('MD-FILLED-TONAL-BUTTON')
    await wrapper.get('[data-testid="game-package-download"]').trigger('click')
    expect(wrapper.emitted('download')?.[0]).toEqual([item])
  })
})
