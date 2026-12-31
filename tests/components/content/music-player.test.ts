/**
 * 详情页里的音乐播放器：封面、正在放的曲目、只显示真有的歌手与专辑；进度与按钮只在放的是本作品时生效；
 * 拖进度条松手才跳；专辑能展开播放列表点歌；有歌词才显示歌词；没有音频、加载中各有自己的样子。
 */
import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import MusicPlayer from '../../../app/components/content/music/MusicPlayer.vue'
import MusicSeekBar from '../../../app/components/content/music/MusicSeekBar.vue'
import { fakeAudioPlayer, isDisabled, musicTrack, setControl, type FakeAudioPlayer } from '../../fixtures/music-player'
import type { MusicPlayableItem } from '../../../app/features/content/model/musicDetail'

// 放着的时候进度条逐帧画波浪：测试结束就卸载，别让动画在环境撤掉后还在跑

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    MusicLyricsPanel: {
      props: ['trackId', 'source', 'currentTime'],
      emits: ['seek'],
      template: '<button data-testid="lyrics-stub" :data-track="trackId" :data-has-source="Boolean(source)" :data-time="currentTime" @click="$emit(\'seek\', 12)" />'
    }
  }
}

const TRACKS = [musicTrack('a', '何为英雄？', '02:30'), musicTrack('b', '第二首'), musicTrack('c', '第三首')]

function mountPlayer(player: FakeAudioPlayer, props: Partial<{ tracks: MusicPlayableItem[]; artist: string; album: string; releaseDate: string; lyricsSource: { format: 'lrc'; content: string } | null; loading: boolean; expandable: boolean }> = {}) {
  return mount(MusicPlayer, {
    props: { title: '【音乐/原创】何为英雄？', artist: '', album: '【音乐/原创】何为英雄？', releaseDate: '', coverUrl: '/api/uploads/cover.png', tracks: TRACKS.slice(0, 1), player, ...props },
    global
  })
}

describe('MusicPlayer', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('shows the cover and the track, and only the artist, album and release date the work really has', () => {
    const wrapper = mountPlayer(fakeAudioPlayer(TRACKS.slice(0, 1)))

    expect(wrapper.get('[data-testid="music-current-title"]').text()).toBe('何为英雄？')
    // 专辑名就是作品标题、也没填歌手：不写「未知音乐人 · 标题」
    expect(wrapper.find('[data-testid="music-track-subtitle"]').exists()).toBe(false)
    expect(wrapper.findAll('img').map(image => image.attributes('src'))).toContain('/api/uploads/cover.png')

    const credited = mountPlayer(fakeAudioPlayer(TRACKS.slice(0, 1)), { artist: '小马乐队', album: '友谊之歌', releaseDate: '2026-07-19' })
    expect(credited.get('[data-testid="music-track-subtitle"]').text()).toBe('小马乐队 · 友谊之歌 · 2026-07-19')

    const releaseOnly = mountPlayer(fakeAudioPlayer(TRACKS.slice(0, 1)), { releaseDate: '2026-07-19' })
    expect(releaseOnly.get('[data-testid="music-track-subtitle"]').text()).toBe('发行于 2026-07-19')
  })

  it('switches to per-track cover and per-track artist when present and falls back to album defaults', async () => {
    const customTracks: MusicPlayableItem[] = [
      { ...musicTrack('a', '第一首'), artist: '独立歌手A', coverUrl: '/api/uploads/track-a.png' },
      { ...musicTrack('b', '第二首') }
    ]
    const player = fakeAudioPlayer(customTracks)
    const wrapper = mountPlayer(player, { tracks: customTracks, artist: '专辑群星', album: '合辑' })

    expect(wrapper.get('[data-testid="music-track-subtitle"]').text()).toBe('独立歌手A · 合辑')
    expect(wrapper.findAll('img').map(image => image.attributes('src'))).toContain('/api/uploads/track-a.png')

    player.activeIndex.value = 1
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="music-track-subtitle"]').text()).toBe('专辑群星 · 合辑')
    expect(wrapper.findAll('img').map(image => image.attributes('src'))).toContain('/api/uploads/cover.png')
  })

  it('leaves the global player alone while it plays another work, and follows it once this work plays', async () => {
    const player = fakeAudioPlayer([musicTrack('x', '别的作品')])
    player.playing.value = true
    player.currentTime.value = 42
    player.duration.value = 180
    const wrapper = mountPlayer(player, { tracks: TRACKS })

    expect(wrapper.get('[data-testid="music-play-toggle"]').attributes('aria-label')).toBe('播放')
    expect(wrapper.get('[data-testid="music-time-current"]').text()).toBe('0:00')
    expect(wrapper.get('[data-testid="music-time-total"]').text()).toBe('2:30')
    expect(isDisabled(wrapper.get('[data-testid="music-seek"]'))).toBe(true)
    expect(isDisabled(wrapper.get('[data-testid="music-next"]'))).toBe(true)
    await wrapper.get('[data-testid="music-play-toggle"]').trigger('click')
    expect(player.toggle).toHaveBeenCalledTimes(1)

    player.tracks.value = TRACKS
    player.activeIndex.value = 1
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="music-track-position"]').text()).toBe('第 2 / 3 首')
    expect(wrapper.get('[data-testid="music-current-title"]').text()).toBe('第二首')
    expect(wrapper.get('[data-testid="music-play-toggle"]').attributes('aria-label')).toBe('暂停')
    expect(wrapper.get('[data-testid="music-time-current"]').text()).toBe('0:42')
    expect(isDisabled(wrapper.get('[data-testid="music-seek"]'))).toBe(false)
    expect(isDisabled(wrapper.get('[data-testid="music-next"]'))).toBe(false)
    await wrapper.get('[data-testid="music-next"]').trigger('click')
    expect(player.next).toHaveBeenCalled()
  })

  it('moves only the handle while scrubbing and seeks on release', async () => {
    const player = fakeAudioPlayer(TRACKS.slice(0, 1))
    player.duration.value = 150
    const wrapper = mountPlayer(player)
    const seek = wrapper.get('[data-testid="music-seek"]')

    await setControl(seek, 'input', { value: 90 })
    expect(wrapper.get('[data-testid="music-time-current"]').text()).toBe('1:30')
    expect(player.seek).not.toHaveBeenCalled()

    await setControl(seek, 'change', { value: 90 })
    expect(player.seek).toHaveBeenCalledWith(90)
  })

  it('waves the progress line only while this work plays and nobody is dragging it', async () => {
    const player = fakeAudioPlayer([musicTrack('x', '别的作品')])
    player.playing.value = true
    player.duration.value = 150
    const wrapper = mountPlayer(player)
    const bar = () => wrapper.findComponent(MusicSeekBar)
    // 全站播放器放着别的作品：这里不动
    expect(bar().props('waving')).toBe(false)

    player.tracks.value = TRACKS.slice(0, 1)
    await wrapper.vm.$nextTick()
    expect(bar().props('waving')).toBe(true)
    expect(bar().props('valueText')).toBe('0:00 / 2:30')

    // 拖动时压平，松手接着动
    await setControl(wrapper.get('[data-testid="music-seek"]'), 'input', { value: 30 })
    expect(bar().props('waving')).toBe(false)
    expect(bar().props('valueText')).toBe('0:30 / 2:30')
    await setControl(wrapper.get('[data-testid="music-seek"]'), 'change', { value: 30 })
    expect(bar().props('waving')).toBe(true)

    player.playing.value = false
    await wrapper.vm.$nextTick()
    expect(bar().props('waving')).toBe(false)
  })

  it('cycles repeat, mutes and unmutes by turning the volume back up', async () => {
    const player = fakeAudioPlayer(TRACKS.slice(0, 1))
    const wrapper = mountPlayer(player)

    const repeat = wrapper.get('[data-testid="music-repeat"]')
    expect(repeat.attributes('aria-label')).toBe('循环模式：不循环')
    await repeat.trigger('click')
    expect(player.cycleRepeat).toHaveBeenCalled()
    player.repeat.value = 'one'
    await wrapper.vm.$nextTick()
    expect(repeat.attributes('aria-label')).toBe('循环模式：单曲循环')
    expect(repeat.find('[data-icon="i-mdi-repeat-once"]').exists()).toBe(true)

    const singleShuffle = wrapper.get('[data-testid="music-shuffle"]')
    expect(isDisabled(singleShuffle)).toBe(true)
    expect(singleShuffle.attributes('aria-label')).toBe('随机播放：关闭')

    await setControl(wrapper.get('[data-testid="music-mute"]'), 'change', { selected: true })
    expect(player.toggleMute).toHaveBeenCalledTimes(1)
    player.muted.value = true
    await setControl(wrapper.get('[data-testid="music-volume"]'), 'input', { value: 40 })
    expect(player.setVolume).toHaveBeenCalledWith(0.4)
    expect(player.toggleMute).toHaveBeenCalledTimes(2)
  })

  it('renders the shuffle toggle beside repeat, enables it for multi-track queues, and reflects active state', async () => {
    const player = fakeAudioPlayer(TRACKS)
    const wrapper = mountPlayer(player, { tracks: TRACKS })
    const shuffle = wrapper.get('[data-testid="music-shuffle"]')

    expect(isDisabled(shuffle)).toBe(false)
    expect(shuffle.classes()).not.toContain('is-on')
    expect(shuffle.attributes('toggle')).toBeDefined()
    expect(shuffle.attributes('selected')).toBe('false')
    expect(shuffle.attributes('aria-label')).toBe('随机播放：关闭')
    expect(shuffle.attributes('aria-label-selected')).toBe('随机播放：开启')
    expect(shuffle.attributes('aria-pressed')).toBeUndefined()
    expect(shuffle.find('[data-icon="i-mdi-shuffle"]').exists()).toBe(true)

    await setControl(shuffle, 'change', { selected: true })
    expect(player.toggleShuffle).toHaveBeenCalledTimes(1)

    player.shuffle.value = true
    await wrapper.vm.$nextTick()
    expect(shuffle.classes()).toContain('is-on')
    expect((shuffle.element as unknown as { selected?: boolean }).selected).toBe(true)
    expect(shuffle.attributes('aria-label')).toBe('随机播放：关闭')
    expect(shuffle.attributes('aria-label-selected')).toBe('随机播放：开启')
    expect(shuffle.attributes('aria-pressed')).toBeUndefined()

    // Duplicate change matching current shuffle state must not double-toggle
    await setControl(shuffle, 'change', { selected: true })
    expect(player.toggleShuffle).toHaveBeenCalledTimes(1)

    await setControl(shuffle, 'change', { selected: false })
    expect(player.toggleShuffle).toHaveBeenCalledTimes(2)
    player.shuffle.value = false
    await wrapper.vm.$nextTick()
    expect((shuffle.element as unknown as { selected?: boolean }).selected).toBe(false)
  })

  it('opens the playlist of an album and plays the chosen track', async () => {
    const player = fakeAudioPlayer(TRACKS)
    const wrapper = mountPlayer(player, { tracks: TRACKS })
    expect(wrapper.find('[data-testid="music-track-queue"]').exists()).toBe(false)

    const toggle = wrapper.get('[data-testid="music-queue-toggle"]')
    expect(toggle.element.tagName).toBe('BUTTON')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(toggle.attributes('aria-controls')).toBe('music-player-queue')

    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    const queue = wrapper.get('[data-testid="music-track-queue"]')
    expect(queue.element.tagName).toBe('UL')
    const items = queue.findAll('li > button')
    expect(items).toHaveLength(3)
    expect(items[0]!.attributes('aria-current')).toBe('true')
    // 选中曲目即常驻显示四柱跳动波形（与视频选集一致，不依赖正在播放状态）
    expect(items[0]!.find('[data-testid="music-queue-playing-wave"]').exists()).toBe(true)
    expect(items[0]!.findAll('[data-testid="music-queue-playing-wave"] i')).toHaveLength(4)
    expect(items[1]!.find('[data-testid="music-queue-playing-wave"]').exists()).toBe(false)
    await items[2]!.trigger('click')
    expect(player.selectTrack).toHaveBeenCalledWith('c')

    const single = mountPlayer(fakeAudioPlayer(TRACKS.slice(0, 1)))
    expect(single.find('[data-testid="music-queue-toggle"]').exists()).toBe(false)
  })

  it('mounts the lyrics panel for instrumental fallback when a track has no lyrics, and seeks from a line only for its own track', async () => {
    const player = fakeAudioPlayer([musicTrack('x', '别的作品')])
    player.currentTime.value = 7
    const wrapper = mountPlayer(player, { lyricsSource: { format: 'lrc', content: '[00:05.00]晨光' } })

    const lyrics = wrapper.get('[data-testid="lyrics-stub"]')
    expect(lyrics.attributes('data-track')).toBe('a')
    expect(lyrics.attributes('data-has-source')).toBe('true')
    expect(lyrics.attributes('data-time')).toBe('0')
    await lyrics.trigger('click')
    expect(player.seek).not.toHaveBeenCalled()

    player.tracks.value = TRACKS.slice(0, 1)
    await wrapper.vm.$nextTick()
    expect(lyrics.attributes('data-time')).toBe('7')
    await lyrics.trigger('click')
    expect(player.seek).toHaveBeenCalledWith(12)

    const instrumental = mountPlayer(player)
    expect(instrumental.get('[data-testid="lyrics-stub"]').attributes('data-has-source')).toBe('false')
    expect(mountPlayer(player, { tracks: [] }).find('[data-testid="lyrics-stub"]').exists()).toBe(false)
  })

  it('says so when the work has no audio, and shows a skeleton while loading', () => {
    const empty = mountPlayer(fakeAudioPlayer(), { tracks: [] })
    expect(empty.get('[data-testid="music-player-empty"]').text()).toBe('这个作品暂时没有可播放的音频来源。')
    expect(empty.find('[data-testid="music-play-toggle"]').exists()).toBe(false)

    const loading = mountPlayer(fakeAudioPlayer(), { loading: true })
    expect(loading.find('[data-testid="music-player-skeleton"]').exists()).toBe(true)
    expect(loading.find('[data-testid="music-play-toggle"]').exists()).toBe(false)
  })

  it('offers the full-screen player only where it is wired up', async () => {
    const wrapper = mountPlayer(fakeAudioPlayer(TRACKS.slice(0, 1)), { expandable: true })
    await wrapper.get('[data-testid="music-player-expand"]').trigger('click')
    expect(wrapper.emitted('expand')).toHaveLength(1)

    expect(mountPlayer(fakeAudioPlayer(TRACKS.slice(0, 1))).find('[data-testid="music-player-expand"]').exists()).toBe(false)
  })
})
