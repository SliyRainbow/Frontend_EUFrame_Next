import { mount } from '@vue/test-utils'
import MusicTrackCard from '../../../app/components/content/cards/MusicTrackCard.vue'

const sample = {
  id: 'music-track-1',
  rank: 1,
  title: '夏日的风',
  artist: '林夕',
  album: '同名专辑',
  duration: '03:42',
  coverHue: 180
}

describe('MusicTrackCard', () => {
  it('renders rank, title, artist - album, and duration', () => {
    const wrapper = mount(MusicTrackCard, { props: { data: sample } })
    expect(wrapper.get('[data-testid="music-track-rank"]').text()).toBe('01')
    expect(wrapper.get('[data-testid="music-track-title"]').text()).toBe('夏日的风')
    const meta = wrapper.get('[data-testid="music-track-meta"]').text()
    expect(meta).toContain('林夕')
    expect(meta).toContain('同名专辑')
    expect(wrapper.get('[data-testid="music-track-duration"]').text()).toBe('03:42')
  })

  it('renders a square cover with gradient based on coverHue', () => {
    const wrapper = mount(MusicTrackCard, { props: { data: sample } })
    const cover = wrapper.get('[data-testid="music-track-cover"]')
    expect(cover.classes()).toEqual(expect.arrayContaining(['size-10', 'rounded']))
    const style = cover.attributes('style') ?? ''
    expect(style).toContain('hsl(180')
  })

  it('pads single digit ranks to two digits', () => {
    const wrapper = mount(MusicTrackCard, { props: { data: { ...sample, rank: 9 } } })
    expect(wrapper.get('[data-testid="music-track-rank"]').text()).toBe('09')
  })
})
