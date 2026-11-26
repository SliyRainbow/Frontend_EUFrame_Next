import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import GameInfoFacts from '../../../app/components/content/detail/GameInfoFacts.vue'
import type { GameInfoSummary } from '../../../app/features/content/presentation/content-game-info'

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' } } }
const empty: GameInfoSummary = { platforms: [], versions: [], developer: '', engine: '', releaseDate: '' }

describe('game information strip', () => {
  it('shows each item with its icon and keeps the names for screen readers and hover hints', () => {
    const wrapper = mount(GameInfoFacts, {
      props: { info: { platforms: ['WINDOWS', 'ANDROID'], versions: ['1.4', '1.3'], developer: 'Studio', engine: 'Godot', releaseDate: '2026/11/01' } },
      global
    })
    const platforms = wrapper.get('[data-testid="game-detail-platforms"]')
    expect(platforms.text()).toContain('Windows')
    expect(platforms.text()).toContain('Android')
    expect(platforms.find('[data-icon="i-mdi-microsoft-windows"]').exists()).toBe(true)
    expect(platforms.attributes('title')).toBe('支持平台：Windows / Android')
    expect(wrapper.get('[data-testid="game-detail-versions"]').text()).toContain('1.4 · 1.3')
    expect(wrapper.get('[data-testid="game-detail-developer"]').attributes('title')).toBe('开发者：Studio')
    expect(wrapper.get('[data-testid="game-detail-engine"]').find('.sr-only').text()).toBe('游戏引擎')
    expect(wrapper.get('[data-testid="game-detail-releaseDate"]').text()).toContain('2026/11/01')
    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('gives every populated card field a visible label and omits empty fields', () => {
    const wrapper = mount(GameInfoFacts, {
      props: { variant: 'card', info: { ...empty, developer: 'Studio', engine: 'Godot' } }, global
    })
    expect(wrapper.findAll('dt').map(label => label.text())).toEqual(['开发者', '游戏引擎'])
    expect(wrapper.findAll('dt.sr-only')).toHaveLength(0)
    expect(wrapper.findAll('dd').map(value => value.text())).toEqual(['Studio', 'Godot'])
    expect(wrapper.classes()).not.toContain('is-balanced')
  })

  it('activates balanced plaque distribution when three or more card fields are present', () => {
    const wrapper = mount(GameInfoFacts, {
      props: { variant: 'card', info: { ...empty, platforms: ['WINDOWS'], developer: 'Bit Assembly', engine: 'Godot' } }, global
    })
    expect(wrapper.classes()).toContain('is-balanced')
  })

  it('leaves out missing items instead of substituting other information', () => {
    const wrapper = mount(GameInfoFacts, { props: { info: { ...empty, engine: 'RPG Maker MV' } }, global })
    expect(wrapper.findAll('dd')).toHaveLength(1)
    expect(wrapper.find('[data-testid="game-detail-platforms"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="game-detail-developer"]').exists()).toBe(false)
  })
})
