import { mount } from '@vue/test-utils'
import MusicTrackCard from '../../../app/components/content/cards/MusicTrackCard.vue'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

const sample = {
  id: 'music-track-1',
  rank: 1,
  title: '夏日的风',
  author: '发布者',
  artist: '林夕',
  album: '同名专辑',
  duration: '03:42',
  coverHue: 180,
  summary: '',
  tags: [],
  date: '',
  views: '0',
  likes: '0'
}

describe('MusicTrackCard', () => {
  it('renders rank, title, artist - album, and duration', () => {
    const wrapper = mount(MusicTrackCard, { props: { data: sample }, global })
    expect(wrapper.get('[data-testid="music-track-rank"]').text()).toBe('01')
    expect(wrapper.get('[data-testid="music-track-title"]').text()).toBe('夏日的风')
    const meta = wrapper.get('[data-testid="music-track-meta"]').text()
    expect(meta).toContain('林夕')
    expect(meta).toContain('同名专辑')
    expect(wrapper.get('[data-testid="music-track-duration"]').text()).toBe('03:42')
    expect(wrapper.get('[data-testid="music-track-card"]').attributes('href')).toBe('/music/music-track-1')
  })

  it('renders a quiet placeholder when cover is missing', () => {
    const wrapper = mount(MusicTrackCard, { props: { data: sample }, global })
    const cover = wrapper.get('[data-testid="music-track-cover"]')
    expect(cover.classes()).toEqual(expect.arrayContaining(['size-14', 'rounded-lg']))
    expect(cover.classes()).toEqual(expect.arrayContaining(['border', 'bg-slate-50']))
    const card = wrapper.get('[data-testid="music-track-card"]')
    expect(card.classes()).toContain('hover:bg-blue-50')
    expect(card.classes()).toContain('focus-visible:ring-2')
    const style = cover.attributes('style') ?? ''
    expect(style).not.toContain('hsl(')
  })

  it('pads single digit ranks to two digits', () => {
    const wrapper = mount(MusicTrackCard, { props: { data: { ...sample, rank: 9 } }, global })
    expect(wrapper.get('[data-testid="music-track-rank"]').text()).toBe('09')
  })
})
