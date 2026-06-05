import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import MusicPage from '../../app/pages/music.vue'

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' } } }

describe('MusicPage', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('renders localized header', () => {
    const wrapper = mount(MusicPage, { global })
    expect(wrapper.get('[data-testid="page-header-title"]').text()).toBe('音乐')
    expect(wrapper.get('[data-testid="page-header-description"]').text()).toContain('声音')
  })

  it('does not render generic channel tabs on static music subpage', () => {
    const wrapper = mount(MusicPage, { global })
    expect(wrapper.find('[data-testid="channel-tabs"]').exists()).toBe(false)
  })

  it('renders a playlist grid section with at least 4 playlists', () => {
    const wrapper = mount(MusicPage, { global })
    expect(wrapper.find('[data-testid="music-playlists"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="music-playlist-card"]').length).toBeGreaterThanOrEqual(4)
  })

  it('renders a NetEase-style track list with at least 8 tracks', () => {
    const wrapper = mount(MusicPage, { global })
    expect(wrapper.find('[data-testid="music-tracks"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="music-track-title"]').length).toBeGreaterThanOrEqual(8)
  })

  it('renders a charts section with 3 chart cards', () => {
    const wrapper = mount(MusicPage, { global })
    const section = wrapper.get('[data-testid="music-charts"]')
    expect(section.text()).toContain('榜单精选')
    const cards = section.findAll('[data-testid="chart-card-name"]')
    expect(cards).toHaveLength(3)
    expect(cards[0]!.text()).toBe('热歌榜')
  })
})
