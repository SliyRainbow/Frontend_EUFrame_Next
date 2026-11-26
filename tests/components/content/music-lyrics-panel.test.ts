/**
 * 歌词：没有歌词写「纯音乐」；静态歌词按纯文本逐行显示；同步歌词高亮当前一句、点一句跳过去；
 * 手动滚动后暂停跟随，点「回到当前歌词」恢复。
 */
import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import MusicLyricsPanel from '../../../app/components/content/music/MusicLyricsPanel.vue'

const global = { stubs: { UIcon: true } }
const LRC = '[00:01.00]晨光落在屋檐\n[00:04.00]风把故事翻页\n[00:08.00]友谊是不灭的灯'

describe('MusicLyricsPanel', () => {
  beforeEach(() => resetNuxtImportMocks())
  afterEach(() => vi.useRealTimers())

  it('says the track is instrumental when there are no lyrics', () => {
    const wrapper = mount(MusicLyricsPanel, { props: { trackId: 'a', source: null, currentTime: 0 }, global })
    expect(wrapper.get('[data-testid="music-lyrics-empty"]').text()).toBe('纯音乐，请欣赏')
  })

  it('shows static lyrics line by line as plain text', () => {
    const wrapper = mount(MusicLyricsPanel, {
      props: { trackId: 'a', source: { format: 'plain', content: '<b>第一行</b>\n第二行' }, currentTime: 0 },
      global
    })
    const lines = wrapper.get('[data-testid="music-lyrics-scroller"]').findAll('p')
    expect(lines.map(line => line.text())).toEqual(['<b>第一行</b>', '第二行'])
    expect(wrapper.find('b').exists()).toBe(false)
    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('highlights the line being sung and jumps to a line when it is clicked', async () => {
    const wrapper = mount(MusicLyricsPanel, { props: { trackId: 'a', source: { format: 'lrc', content: LRC }, currentTime: 5 }, global })

    const lines = wrapper.findAll('[data-testid="music-lyrics-scroller"] button')
    expect(lines[1]!.attributes('aria-current')).toBe('true')
    expect(lines[1]!.classes()).toContain('is-active')
    await lines[2]!.trigger('click')
    expect(wrapper.emitted('seek')).toEqual([[8]])
  })

  it('stops following after a manual scroll until asked to go back to the current line', async () => {
    vi.useFakeTimers()
    const wrapper = mount(MusicLyricsPanel, { props: { trackId: 'a', source: { format: 'lrc', content: LRC }, currentTime: 2 }, global })
    expect(wrapper.find('[data-testid="music-lyrics-back-current"]').exists()).toBe(false)

    await wrapper.get('[data-testid="music-lyrics-scroller"]').trigger('wheel')
    vi.advanceTimersByTime(200)
    await wrapper.vm.$nextTick()
    const back = wrapper.get('[data-testid="music-lyrics-back-current"]')
    expect(back.text()).toBe('回到当前歌词')

    await back.trigger('click')
    expect(wrapper.find('[data-testid="music-lyrics-back-current"]').exists()).toBe(false)
  })

  it('renders credit headers and long instrumental interludes cleanly without stray ellipsis clutter', () => {
    const richLrc = [
      '{"t":0,"c":[{"tx":"作词: "},{"tx":"AJ Griffiths"}]}',
      '[00:10.00]Hello world',
      '[00:15.00]',
      '[00:35.00]Next verse',
      '[00:38.00]',
      '[00:38.50]Immediate follow-up'
    ].join('\n')
    const wrapper = mount(MusicLyricsPanel, {
      props: { trackId: 'a', source: { format: 'lrc', content: richLrc }, currentTime: 18 },
      global
    })
    const buttons = wrapper.findAll('[data-testid="music-lyrics-scroller"] button')
    expect(buttons).toHaveLength(5)
    expect(buttons[0]!.classes()).toContain('is-credit')
    expect(buttons[0]!.text()).toBe('作词: AJ Griffiths')
    expect(buttons[2]!.classes()).toEqual(expect.arrayContaining(['is-interlude', 'is-active']))
    expect(buttons[2]!.attributes('aria-label')).toBe('纯音乐，请欣赏')
    expect(buttons.some(button => button.text() === '…')).toBe(false)
  })
})
