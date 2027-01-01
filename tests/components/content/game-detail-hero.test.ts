import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import GameDetailHero from '../../../app/components/content/detail/GameDetailHero.vue'
import type { GameInfoSummary } from '../../../app/features/content/presentation/gameInfo'

const info: GameInfoSummary = { platforms: ['WINDOWS'], versions: ['1.4.0'], developer: 'Studio', engine: 'Godot', releaseDate: '2026/11/01' }
const global = { stubs: { UIcon: true } }

describe('game detail hero', () => {
  it('shows one cover and game information in the same card without media navigation', () => {
    const wrapper = mount(GameDetailHero, { props: { url: '/cover.jpg', title: 'Game', info }, global })
    expect(wrapper.get('[data-testid="game-detail-cover"]').attributes('src')).toBe('/cover.jpg')
    expect(wrapper.get('[data-testid="game-detail-hero-info"]').text()).toContain('Windows')
    expect(wrapper.find('video').exists()).toBe(false)
    expect(wrapper.findAll('button')).toHaveLength(1)
  })

  it('opens full-cover preview with the button and keyboard while information remains outside the picture', async () => {
    const wrapper = mount(GameDetailHero, { props: { url: '/cover.jpg', title: 'Game', info }, global })
    await wrapper.get('[data-testid="game-detail-hero-info"]').trigger('click')
    expect(wrapper.find('dialog').exists()).toBe(false)
    await wrapper.get('[data-testid="game-detail-cover-frame"]').trigger('keydown', { key: 'Enter' })
    await vi.dynamicImportSettled()
    await nextTick()
    expect(wrapper.find('dialog').exists()).toBe(true)
    expect(wrapper.get('[data-testid="game-detail-cover-frame"]').find('[data-testid="game-detail-info"]').exists()).toBe(false)
  })

  it('keeps information available after cover failure and retries the same authored cover', async () => {
    const wrapper = mount(GameDetailHero, { props: { url: '/cover.jpg', title: 'Game', info }, global })
    await wrapper.get('[data-testid="game-detail-cover"]').trigger('error')
    expect(wrapper.find('[data-testid="game-detail-cover-retry"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="game-detail-hero-info"]').text()).toContain('Godot')
    await wrapper.get('[data-testid="game-detail-cover-retry"]').trigger('click')
    expect(wrapper.get('[data-testid="game-detail-cover"]').attributes('src')).toBe('/cover.jpg')
  })

  it('ignores an outgoing cover error when the selected work changes', async () => {
    const wrapper = mount(GameDetailHero, { props: { url: '/old.jpg', title: 'Old game', info }, global })
    const outgoing = wrapper.get('[data-testid="game-detail-cover"]')
    await wrapper.get('[data-testid="game-detail-cover-expand"]').trigger('click')
    await wrapper.setProps({ url: '/new.jpg', title: 'New game' })
    await outgoing.trigger('error')
    expect(wrapper.get('[data-testid="game-detail-cover"]').attributes('src')).toBe('/new.jpg')
    expect(wrapper.find('dialog').exists()).toBe(false)
    expect(wrapper.find('[data-testid="game-detail-cover-retry"]').exists()).toBe(false)
  })

  it('uses matching cover and information loading regions', () => {
    const wrapper = mount(GameDetailHero, { props: { title: 'Game', loading: true }, global })
    expect(wrapper.find('[data-testid="game-detail-cover-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="game-info-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="game-detail-cover"]').exists()).toBe(false)
  })

  it.each(['', 'javascript:alert(1)'])('keeps information in the hero without an empty cover frame: %s', (url) => {
    const wrapper = mount(GameDetailHero, { props: { url, title: 'Game', info }, global })
    expect(wrapper.get('[data-testid="game-detail-hero-info"]').text()).toContain('Godot')
    expect(wrapper.find('[data-testid="game-detail-cover-frame"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="game-detail-cover-skeleton"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="game-detail-cover-retry"]').exists()).toBe(false)
  })

  it('omits the hero when neither a cover nor game information is available', () => {
    const wrapper = mount(GameDetailHero, { props: { title: 'Game' }, global })
    expect(wrapper.find('[data-testid="game-detail-hero"]').exists()).toBe(false)
  })
})
