import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import MusicLyricsPanel from '../../../app/components/content/detail/MusicLyricsPanel.vue'

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' } } }

describe('MusicLyricsPanel', () => {
  it('shows the instrumental message without lyrics', () => {
    const wrapper = mount(MusicLyricsPanel, { props: { trackId: 'a', source: null, currentTime: 0 }, global })
    expect(wrapper.get('[data-testid="music-lyrics-empty"]').text()).toContain('纯音乐，请欣赏')
  })

  it('renders plain lyrics as text instead of HTML', () => {
    const wrapper = mount(MusicLyricsPanel, { props: { trackId: 'a', source: { format: 'plain', content: 'Line 1\n<script>alert(1)</script>' }, currentTime: 0 }, global })
    expect(wrapper.findAll('[data-testid="music-lyrics-scroller"] button')).toHaveLength(2)
    expect(wrapper.find('script').exists()).toBe(false)
    expect(wrapper.text()).toContain('<script>alert(1)</script>')
  })

  it('highlights synced lyrics and seeks when a timed line is clicked', async () => {
    const wrapper = mount(MusicLyricsPanel, { props: { trackId: 'a', source: { format: 'lrc', content: '[00:01]A\n[00:03]B' }, currentTime: 3.2 }, global })
    const lines = wrapper.findAll('[data-testid="music-lyrics-scroller"] button')
    expect(lines[1]!.attributes('aria-current')).toBe('true')
    await lines[0]!.trigger('click')
    expect(wrapper.emitted('seek')?.[0]).toEqual([1])
  })

  it('supports accessible collapse and preview', async () => {
    const wrapper = mount(MusicLyricsPanel, { props: { trackId: 'a', source: { format: 'plain', content: 'Line 1\nLine 2' }, currentTime: 0 }, global })
    const toggle = wrapper.get('[data-testid="music-lyrics-toggle"]')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    await toggle.trigger('click')
    await nextTick()
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(wrapper.get('[data-testid="music-lyrics-preview"]').text()).toBe('Line 1')
  })
})
