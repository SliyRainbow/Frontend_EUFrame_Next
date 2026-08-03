import { mount } from '@vue/test-utils'
import { computed, ref } from 'vue'
import MusicPlayerPanel from '../../../app/components/content/detail/MusicPlayerPanel.vue'
import musicPlayerPanelSource from '../../../app/components/content/detail/MusicPlayerPanel.vue?raw'
import MusicSourcePlaceholderCard from '../../../app/components/content/detail/MusicSourcePlaceholderCard.vue'
import MusicDetailMediaStage from '../../../app/components/content/detail/MusicDetailMediaStage.vue'
import PlayableItemList from '../../../app/components/content/detail/PlayableItemList.vue'
import type { AudioPlayerController } from '../../../app/composables/content/useAudioPlayer'
const track = { id: 'a', title: 'Track A', sourceUrl: 'https://cdn/a.mp3', duration: '03:00', fileName: 'a.mp3', mimeType: 'audio/mpeg', downloadUrl: 'https://cdn/a.mp3' }
function player(overrides: Partial<AudioPlayerController> = {}): AudioPlayerController { const activeIndex = ref(0); const activeTrack = computed(() => track); return { activeIndex, activeId: computed(() => 'a'), activeTrack, playing: ref(false), currentTime: ref(0), duration: ref(180), volume: ref(1), muted: ref(false), repeat: ref('off'), error: ref(''), loading: ref(false), toggle: vi.fn(async () => {}), playIndex: vi.fn(async () => {}), selectTrack: vi.fn(), seek: vi.fn(), setVolume: vi.fn(), toggleMute: vi.fn(), cycleRepeat: vi.fn(), previous: vi.fn(), next: vi.fn(), pause: vi.fn(), ...overrides } }
const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' } } }
const stageProps = { articleId: 'release-1', title: 'Release', artist: 'Artist', album: 'Album', coverUrl: '', player: player() }

describe('music detail components', () => {
  it.each([
    { audio: [track], expected: 'music-player' },
    { audio: [], expected: 'music-source-placeholder' }
  ])('renders the audio player or audio placeholder: $expected', ({ audio, expected }) => {
    const wrapper = mount(MusicDetailMediaStage, { props: { ...stageProps, audioSources: audio }, global })
    expect(wrapper.find(`[data-testid="${expected}"]`).exists()).toBe(true)
    expect(wrapper.find('video').exists()).toBe(false)
    expect(wrapper.find('[role="tablist"]').exists()).toBe(false)
    expect(wrapper.find('[role="tab"]').exists()).toBe(false)
  })

  it('renders only the media skeleton while base detail is pending', () => {
    const wrapper = mount(MusicDetailMediaStage, { props: { ...stageProps, audioSources: [], loading: true }, global })
    const skeleton = wrapper.get('[data-testid="music-media-stage-skeleton"]')
    expect(skeleton.classes()).toEqual(expect.arrayContaining(['bg-white', 'ring-slate-100', 'dark:bg-slate-900', 'dark:ring-slate-800']))
    expect(skeleton.classes()).not.toContain('bg-slate-900')
    expect(skeleton.findAll('.animate-pulse').every(item => item.classes().some(name => name.startsWith('dark:bg-')))).toBe(true)
    expect(wrapper.find('[data-testid="music-player"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="music-source-placeholder"]').exists()).toBe(false)
  })

  it('renders restrained player chrome without speed or duplicate download controls', async () => {
    const controller = player()
    const wrapper = mount(MusicPlayerPanel, { props: { articleId: 'release-1', title: 'Release', artist: 'Artist', album: 'Album', coverUrl: '', tracks: [track], player: controller }, global })
    const panel = wrapper.get('[data-testid="music-player"]')
    expect(panel.attributes('style')).toContain('--music-bg-start')
    expect(panel.attributes('style')).toContain('--music-bg-middle')
    expect(panel.attributes('style')).toContain('--music-accent-soft')
    expect(panel.classes()).toContain('rounded-[var(--md-sys-shape-extra-large)]')
    expect(panel.classes()).not.toContain('rounded-3xl')
    expect(wrapper.get('[data-testid="music-record"]').classes()).toContain('rounded-full')
    expect(wrapper.find('select').exists()).toBe(false)
    expect(wrapper.find('a[download]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="music-play-toggle"]').attributes('aria-label')).toBe('播放')
    await wrapper.get('[data-testid="music-play-toggle"]').trigger('click')
    expect(controller.toggle).toHaveBeenCalled()
  })

  it('renders immersive lyrics in the player main area and keeps the queue below it', async () => {
    const controller = player()
    const wrapper = mount(MusicPlayerPanel, { props: { articleId: 'release-1', title: 'Release', artist: 'Artist', album: 'Album', coverUrl: '', tracks: [track, { ...track, id: 'b', title: 'Track B' }], lyricsSource: { format: 'plain', content: 'Line one' }, player: controller }, global })
    const lyrics = wrapper.get('[data-testid="music-lyrics-panel"]')
    expect(lyrics.classes()).toContain('text-white')
    expect(lyrics.classes()).not.toContain('xl:min-h-[25rem]')
    expect(lyrics.classes()).not.toContain('min-h-64')
    expect(lyrics.find('[data-testid="music-lyrics-toggle"]').exists()).toBe(false)
    expect(lyrics.text()).not.toContain('歌词')
    expect(wrapper.text()).toContain('Line one')
    const toggle = wrapper.get('[data-testid="music-queue-toggle"]')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('[data-testid="playable-item-list"]').exists()).toBe(false)
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(wrapper.findAll('[data-testid="playable-item-list"]')).toHaveLength(1)
    const list = wrapper.get('[data-testid="playable-item-list"]')
    expect(list.classes()).toContain('playable-player')
    expect(list.classes()).not.toContain('bg-white')
    expect(lyrics.element.compareDocumentPosition(list.element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await list.findAll('button')[1]!.trigger('click')
    expect(controller.selectTrack).toHaveBeenCalledWith('b')
  })

  it('keeps the desktop two-column layout non-interactive and removes the now-playing label', async () => {
    const matchMedia = vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList)
    const wrapper = mount(MusicPlayerPanel, { props: { articleId: 'release-1', title: 'Release', artist: 'Artist', album: 'Album', coverUrl: '', tracks: [track], player: player() }, global })
    const main = wrapper.get('[data-testid="music-player-main"]')
    const recordView = wrapper.get('[data-testid="music-record-view"]')
    const trackInfo = wrapper.get('[data-testid="music-track-info"]')
    const lyricsView = wrapper.get('[data-testid="music-lyrics-view"]')
    expect(wrapper.find('[data-testid="music-mobile-view-toggle"]').exists()).toBe(false)
    expect(recordView.classes()).not.toContain('xl:col-start-1')
    expect(trackInfo.classes()).not.toContain('xl:col-start-2')
    expect(lyricsView.classes()).not.toContain('xl:col-start-2')
    expect(trackInfo.text()).not.toContain('正在播放')
    expect(trackInfo.text()).toContain('Track A')
    expect(trackInfo.text()).toContain('Artist · Album')
    expect(trackInfo.element.compareDocumentPosition(lyricsView.element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(wrapper.get('[data-testid="music-lyrics-empty"]').text()).toContain('纯音乐，请欣赏')
    expect(musicPlayerPanelSource).toContain('container-type:inline-size')
    expect(musicPlayerPanelSource).toContain('@container(min-width:48rem)')
    expect(musicPlayerPanelSource).toContain('.music-primary-view{display:contents}')
    expect(musicPlayerPanelSource).toContain('max-width:15rem')
    expect(musicPlayerPanelSource).toContain('.music-lyrics-view{grid-column:2;grid-row:2;height:14rem')
    expect(musicPlayerPanelSource).not.toContain('min-h-[25rem]')
    expect(musicPlayerPanelSource).not.toMatch(/@container\(min-width:48rem\)[\s\S]*?\.is-record[^}]*music-lyrics-view/)
    await main.trigger('click')
    expect(main.classes()).toContain('is-record')
    matchMedia.mockRestore()
  })

  it('switches mobile views from the main area, supports keyboard, and isolates lyric-line seeking', async () => {
    const matchMedia = vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList)
    const activeId = ref('a')
    const controller = player({ activeId: computed(() => activeId.value) })
    const wrapper = mount(MusicPlayerPanel, { props: { articleId: 'release-1', title: 'Release', artist: 'Artist', album: 'Album', coverUrl: '', tracks: [track, { ...track, id: 'b' }], lyricsSource: { format: 'lrc', content: '[00:01]Line one' }, player: controller }, global })
    const main = wrapper.get('[data-testid="music-player-main"]')
    expect(wrapper.find('[data-testid="music-mobile-view-toggle"]').exists()).toBe(false)
    expect(main.classes()).toContain('is-record')
    expect(main.attributes('tabindex')).toBe('0')
    expect(main.attributes('aria-label')).toBe('显示滚动歌词')
    expect(musicPlayerPanelSource).toContain('@container(min-width:48rem)')
    expect(musicPlayerPanelSource).toContain('transition:opacity .24s ease,transform .24s ease,visibility 0s linear 0s')
    expect(musicPlayerPanelSource).toContain('visibility:hidden;pointer-events:none;opacity:0')
    expect(wrapper.find('[data-testid="music-seek"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="music-play-toggle"]').exists()).toBe(true)
    await main.trigger('click')
    expect(main.classes()).toContain('is-lyrics')
    expect(main.attributes('aria-label')).toBe('显示唱片与歌曲信息')
    const lyricLine = wrapper.get('[data-testid="music-lyrics-scroller"] button')
    await lyricLine.trigger('click')
    expect(controller.seek).toHaveBeenCalledWith(1)
    expect(main.classes()).toContain('is-lyrics')
    await main.trigger('keydown', { key: ' ' })
    expect(main.classes()).toContain('is-record')
    await main.trigger('keydown', { key: 'Enter' })
    expect(main.classes()).toContain('is-lyrics')
    activeId.value = 'b'
    await wrapper.vm.$nextTick()
    expect(main.classes()).toContain('is-record')
    matchMedia.mockRestore()
  })

  it('disables mobile stage switching without a lyrics source while keeping the desktop instrumental panel', async () => {
    const matchMedia = vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList)
    const wrapper = mount(MusicPlayerPanel, { props: { articleId: 'release-1', title: 'Release', artist: 'Artist', album: 'Album', coverUrl: '', tracks: [track], player: player() }, global })
    const main = wrapper.get('[data-testid="music-player-main"]')
    expect(main.classes()).toContain('has-no-lyrics')
    expect(main.attributes('tabindex')).toBeUndefined()
    expect(main.attributes('aria-label')).toBeUndefined()
    expect(wrapper.get('[data-testid="music-lyrics-empty"]').text()).toContain('纯音乐，请欣赏')
    expect(musicPlayerPanelSource).toContain('.music-player-main.has-no-lyrics .music-lyrics-view{display:none}')
    expect(musicPlayerPanelSource).toContain('.music-player-main.has-no-lyrics .music-lyrics-view{display:block}')
    await main.trigger('click')
    await main.trigger('keydown', { key: 'Enter' })
    expect(main.classes()).toContain('is-record')
    expect(main.classes()).not.toContain('is-lyrics')
    matchMedia.mockRestore()
  })

  it('hides the queue control for a single track', () => {
    const wrapper = mount(MusicPlayerPanel, { props: { articleId: 'release-1', title: 'Release', artist: 'Artist', album: 'Album', coverUrl: '', tracks: [track], player: player() }, global })
    expect(wrapper.find('[data-testid="music-queue-toggle"]').exists()).toBe(false)
  })

  it('delegates transport, repeat, mute, seek and volume controls', async () => {
    const controller = player()
    const wrapper = mount(MusicPlayerPanel, { props: { articleId: 'release-1', title: 'Release', artist: 'Artist', album: 'Album', coverUrl: '', tracks: [track, { ...track, id: 'b' }], player: controller }, global })
    await wrapper.get('button[aria-label="上一首"]').trigger('click')
    await wrapper.get('button[aria-label="下一首"]').trigger('click')
    await wrapper.get('button[aria-label^="循环模式"]').trigger('click')
    await wrapper.get('button[aria-label="静音"]').trigger('click')
    await wrapper.get('[data-testid="music-seek"]').setValue('42')
    await wrapper.get('[data-testid="music-volume"]').setValue('0.5')
    expect(controller.previous).toHaveBeenCalled()
    expect(controller.next).toHaveBeenCalled()
    expect(controller.cycleRepeat).toHaveBeenCalled()
    expect(controller.toggleMute).toHaveBeenCalled()
    expect(controller.seek).toHaveBeenCalledWith(42)
    expect(controller.setVolume).toHaveBeenCalledWith(0.5)
    expect(wrapper.get('[data-testid="music-seek"]').attributes('aria-valuetext')).toBe('0:00 / 3:00')
  })

  it('marks the record as playing and provides reduced-motion animation override', () => {
    const wrapper = mount(MusicPlayerPanel, { props: { articleId: 'release-1', title: 'Release', artist: 'Artist', album: 'Album', coverUrl: '', tracks: [track], player: player({ playing: ref(true) }) }, global })
    const record = wrapper.get('[data-testid="music-record"]')
    expect(record.classes()).toContain('is-playing')
    expect(record.classes()).toContain('motion-reduce:animate-none')
    expect(musicPlayerPanelSource).toMatch(/@media\(prefers-reduced-motion:reduce\)[\s\S]*?\.music-primary-view,\.music-lyrics-view[\s\S]*?transition:none/)
  })

  it('renders a compact palette placeholder without amber alert classes', () => {
    const wrapper = mount(MusicSourcePlaceholderCard, { props: { articleId: 'release-1', title: 'Release', artist: 'Artist', album: 'Album' }, global })
    const placeholder = wrapper.get('[data-testid="music-source-placeholder"]')
    expect(wrapper.text()).toContain('音频暂不可用')
    expect(wrapper.text()).toContain('没有可播放的音频来源')
    expect(wrapper.text()).toContain('Artist · Album')
    expect(placeholder.classes()).toContain('rounded-[var(--md-sys-shape-extra-large)]')
    expect(placeholder.classes()).not.toContain('rounded-3xl')
    expect(wrapper.get('[data-testid="music-placeholder-record"]').classes()).toContain('rounded-full')
    expect(wrapper.get('button').attributes('disabled')).toBeDefined()
    expect(wrapper.html()).not.toContain('amber')
  })

  it('marks active playable items with aria-current and an equalizer icon', () => {
    const wrapper = mount(PlayableItemList, { props: { items: [track], activeId: 'a', title: '曲目' } })
    expect(wrapper.get('button').attributes('aria-current')).toBe('true')
    expect(wrapper.find('[data-testid="playable-active-icon"]').exists()).toBe(true)
  })
})
