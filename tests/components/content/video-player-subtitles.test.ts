/**
 * 播放器的字幕与预览模式：开播挂上第一条字幕，设置里可以关掉或切换（作者填的名称按原文显示）；
 * 换集时在同一个播放器里换上那一集的字幕，那一集没有就收起；审核台的预览不带弹幕、浮窗，也不接着上次的位置播。
 * 字幕由本页带着 cookie 取下来再交给播放器（片源与字幕可能在媒体网关上），卸载时释放。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import VideoPlayerPanel from '../../../app/components/content/detail/VideoPlayerPanel.vue'
import { loadSubtitleBlobUrl, MediaFileLoadError } from '../../../app/features/content/api/media-files'
import type { VideoPlayerDTO, VideoPlayerSubtitle } from '../../../app/features/content/model/video-detail'


// 播放器拿到的是本页取下来的字幕（真正的取法见 tests/unit/media-file.test.ts），这里换成看得出原地址的 blob 地址
vi.mock('../../../app/features/content/api/media-files', async importOriginal => ({
  ...await importOriginal<typeof import('../../../app/features/content/api/media-files')>(),
  loadSubtitleBlobUrl: vi.fn(async (url: string) => `blob:${url}`)
}))
const grants = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('../../../app/features/content/api/content-media-assets', () => ({ getMediaAssetAccess: grants.get }))
const session = { sessionKey: ref('guest:1') }
vi.mock('../../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' } } }

interface SubtitleChoice { html: string, subtitleIndex: number }
interface SubtitleSetting { selector: SubtitleChoice[], onSelect: (item: SubtitleChoice) => string }
interface MockArtplayer {
  option: {
    subtitle?: Record<string, unknown>, plugins?: unknown[], autoMini?: boolean, autoPlayback?: boolean
    moreVideoAttr?: Record<string, unknown>, contextmenu?: Array<{ html: string }>
  }
  url: string
  poster: string
  currentTime: number
  notice: { show: string }
  subtitle: { show: boolean, switch: ReturnType<typeof vi.fn> }
  setting: { find: (name: string) => unknown }
  switchUrl: ReturnType<typeof vi.fn>
  play: ReturnType<typeof vi.fn<() => Promise<void>>>
  pause: ReturnType<typeof vi.fn<() => void>>
  readonly playing: boolean
  video: HTMLVideoElement
  emit: (event: string) => void
}

const lastPlayer = () => (globalThis as Record<string, unknown>).__lastMockArtplayer as MockArtplayer
const subtitleSetting = (art: MockArtplayer) => art.setting.find('subtitle') as SubtitleSetting | undefined

function player(overrides: Partial<VideoPlayerDTO> = {}): VideoPlayerDTO {
  return { provider: 'artplayer', sourceUrl: '/ep1.mp4', posterUrl: '/poster1.jpg', duration: '01:00', danmakuCount: 0, subtitles: [], ...overrides }
}

const chinese: VideoPlayerSubtitle = { url: '/ep1.zh.ass', type: 'ass', label: '中文' }
const tagged: VideoPlayerSubtitle = { url: '/ep1.en.srt', type: 'srt', label: '<b>English</b>' }

describe('VideoPlayerPanel subtitles', () => {
  beforeEach(() => { session.sessionKey.value = 'guest:1' })

  it('lets the viewer retry the same episode after its initial grant fails', async () => {
    grants.get.mockRejectedValueOnce(new Error('Media service temporarily unavailable'))
      .mockResolvedValueOnce({ url: '/recovered.mp4', credentials: 'include', method: 'GET', headers: {} })
    const wrapper = mount(VideoPlayerPanel, { props: { player: player({ sourceUrl: '/api/v1/media/7/content' }) }, global })
    await flushPromises()
    expect(wrapper.find('[data-testid="video-player-skeleton"]').exists()).toBe(false)
    const retry = wrapper.get('[data-testid="video-player-retry"]')
    await retry.trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="load-error-state"]').exists()).toBe(false)
    expect(lastPlayer().url).toBe('/recovered.mp4')
    wrapper.unmount()
  })

  it('shows the first subtitle when playback starts and lists every one under settings', async () => {
    mount(VideoPlayerPanel, { props: { player: player({ subtitles: [chinese, tagged] }) }, global })
    await flushPromises()

    const art = lastPlayer()
    expect(art.subtitle.switch).toHaveBeenCalledWith('blob:/ep1.zh.ass', expect.objectContaining({ type: 'ass', escape: true }))
    expect(subtitleSetting(art)?.selector.map(item => item.html)).toEqual(['关闭', '中文', '&lt;b&gt;English&lt;/b&gt;'])
  })

  it('turns subtitles off or switches to another one from the settings', async () => {
    mount(VideoPlayerPanel, { props: { player: player({ subtitles: [chinese, tagged] }) }, global })
    await flushPromises()
    const art = lastPlayer()
    const setting = subtitleSetting(art)!

    setting.onSelect(setting.selector[0]!)
    expect(art.subtitle.show).toBe(false)

    setting.onSelect(setting.selector[2]!)
    await flushPromises()
    expect(art.subtitle.show).toBe(true)
    // 选了才提示「切换字幕」，提示里的名称同样转义
    expect(art.subtitle.switch).toHaveBeenLastCalledWith('blob:/ep1.en.srt', expect.objectContaining({ url: 'blob:/ep1.en.srt', type: 'srt', name: '&lt;b&gt;English&lt;/b&gt;' }))
  })

  it('swaps in the next episode subtitles in the same player and hides them for an episode without any', async () => {
    const wrapper = mount(VideoPlayerPanel, { props: { player: player({ subtitles: [chinese] }) }, global })
    await flushPromises()
    const art = lastPlayer()

    await wrapper.setProps({ player: player({ sourceUrl: '/ep2.mp4', posterUrl: '/poster2.jpg', subtitles: [{ url: '/ep2.zh.srt', type: 'srt', label: '中文' }] }) })
    await flushPromises()
    expect(lastPlayer()).toBe(art)
    expect(art.switchUrl).toHaveBeenCalledWith('/ep2.mp4')
    expect(art.poster).toBe('/poster2.jpg')
    expect(art.subtitle.show).toBe(true)
    expect(art.subtitle.switch).toHaveBeenLastCalledWith('blob:/ep2.zh.srt', expect.objectContaining({ type: 'srt' }))
    // 换集自动换上的不弹提示
    expect(art.subtitle.switch.mock.lastCall?.[1]).not.toHaveProperty('name')

    await wrapper.setProps({ player: player({ sourceUrl: '/ep3.mp4', subtitles: [] }) })
    await flushPromises()
    expect(art.subtitle.show).toBe(false)
    expect(subtitleSetting(art)).toBeUndefined()
  })

  it('releases the subtitles it fetched when the player goes away', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    const wrapper = mount(VideoPlayerPanel, { props: { player: player({ subtitles: [chinese, tagged] }) }, global })
    await flushPromises()

    wrapper.unmount()
    await flushPromises()

    // 只取过开播挂上的那一条
    expect(revoke.mock.calls.map(call => call[0])).toEqual(['blob:/ep1.zh.ass'])
    revoke.mockRestore()
  })

  it('asks for the video with the site cookies and offers no way to copy its address', async () => {
    mount(VideoPlayerPanel, { props: { player: player() }, global })
    await flushPromises()

    // 片源可能跳到媒体网关，网关只认本浏览器的会话 cookie
    expect(lastPlayer().option.moreVideoAttr).toMatchObject({ crossOrigin: 'use-credentials' })
    expect(lastPlayer().option.contextmenu?.map(item => item.html)).toEqual(['视频统计信息'])
  })

  it('uses anonymous CORS for provider grants and restores playback after an expired range request', async () => {
    grants.get.mockResolvedValueOnce({ url: 'https://objects.example/first', method: 'GET', headers: {},
      credentials: 'omit', expiresAt: '2000-01-01T00:00:00Z' })
    const wrapper = mount(VideoPlayerPanel, { props: { player: player({ sourceUrl: '/api/v1/media/7/content' }) }, global })
    await flushPromises()
    const art = lastPlayer()
    expect(art.url).toBe('https://objects.example/first')
    expect(art.option.moreVideoAttr).toMatchObject({ crossOrigin: 'anonymous' })
    art.currentTime = 240
    await art.play()
    grants.get.mockResolvedValueOnce({ url: 'https://objects.example/renewed', method: 'GET', headers: {},
      credentials: 'omit', expiresAt: '2099-01-01T00:00:00Z' })
    art.emit('video:error')
    art.emit('video:error')
    await flushPromises()
    expect(art.switchUrl).toHaveBeenCalledTimes(1)
    expect(art.switchUrl).toHaveBeenCalledWith('https://objects.example/renewed')
    expect(art.video.crossOrigin).toBe('anonymous')
    expect(art.currentTime).toBe(240)
    expect(art.playing).toBe(true)
    grants.get.mockResolvedValueOnce({ url: 'https://gateway.example/next', method: 'GET', headers: {},
      credentials: 'include', expiresAt: '2099-01-01T00:00:00Z' })
    await wrapper.setProps({ player: player({ sourceUrl: '/api/v1/media/8/content' }) })
    await flushPromises()
    expect(art.switchUrl).toHaveBeenLastCalledWith('https://gateway.example/next')
    expect(art.video.crossOrigin).toBe('use-credentials')
  })

  it('previews without danmaku, the floating mini player or resuming from last time', async () => {
    const wrapper = mount(VideoPlayerPanel, { props: { player: player(), preview: true }, global })
    await flushPromises()

    expect(wrapper.find('[data-testid="danmaku-input-bar"]').exists()).toBe(false)
    expect(lastPlayer().option).toMatchObject({ autoMini: false, autoPlayback: false })
    expect(lastPlayer().option.plugins).toHaveLength(1)
  })

  it('ignores late selections and keeps subtitles off when a pending selection finishes', async () => {
    mount(VideoPlayerPanel, { props: { player: player({ subtitles: [chinese, tagged] }) }, global })
    await flushPromises()
    const art = lastPlayer()
    const setting = subtitleSetting(art)!
    let finishOld!: (url: string) => void
    let finishNew!: (url: string) => void
    vi.mocked(loadSubtitleBlobUrl)
      .mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve }))
      .mockImplementationOnce(() => new Promise(resolve => { finishNew = resolve }))
    setting.onSelect(setting.selector[1]!)
    setting.onSelect(setting.selector[2]!)
    finishNew('blob:newest')
    await flushPromises()
    finishOld('blob:obsolete')
    await flushPromises()
    expect(art.subtitle.switch).toHaveBeenLastCalledWith('blob:newest', expect.anything())

    let finishAfterOff!: (url: string) => void
    vi.mocked(loadSubtitleBlobUrl).mockImplementationOnce(() => new Promise(resolve => { finishAfterOff = resolve }))
    setting.onSelect(setting.selector[1]!)
    setting.onSelect(setting.selector[0]!)
    finishAfterOff('blob:after-off')
    await flushPromises()
    expect(art.subtitle.show).toBe(false)
    expect(art.subtitle.switch).not.toHaveBeenCalledWith('blob:after-off', expect.anything())
  })

  it('revalidates a stable subtitle URL after switching sessions and releases stale blobs', async () => {
    mount(VideoPlayerPanel, { props: { player: player({ subtitles: [chinese] }) }, global })
    await flushPromises()
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    vi.mocked(loadSubtitleBlobUrl).mockRejectedValueOnce(new MediaFileLoadError('unavailable', 10))
    session.sessionKey.value = 'another-account:2'
    expect(lastPlayer().subtitle.show).toBe(false)
    await flushPromises()
    expect(lastPlayer().subtitle.show).toBe(false)
    expect(revoke).toHaveBeenCalledWith('blob:/ep1.zh.ass')
    revoke.mockRestore()
  })

  it('keeps the video and playback position when the session is revalidated', async () => {
    mount(VideoPlayerPanel, { props: { player: player({ subtitles: [chinese] }) }, global })
    await flushPromises()
    const art = lastPlayer()
    art.currentTime = 23
    const subtitleReads = vi.mocked(loadSubtitleBlobUrl).mock.calls.length

    session.sessionKey.value = 'revalidated:2'
    await flushPromises()

    expect(lastPlayer()).toBe(art)
    expect(art.switchUrl).not.toHaveBeenCalled()
    expect(art.currentTime).toBe(23)
    expect(art.play).not.toHaveBeenCalled()
    expect(art.pause).not.toHaveBeenCalled()
    expect(vi.mocked(loadSubtitleBlobUrl).mock.calls.length).toBe(subtitleReads + 1)
  })

  it('updates subtitles without switching an unchanged video source', async () => {
    const wrapper = mount(VideoPlayerPanel, { props: { player: player({ subtitles: [chinese] }) }, global })
    await flushPromises()
    const art = lastPlayer()
    art.currentTime = 19

    await wrapper.setProps({ player: player({ subtitles: [tagged] }) })
    await flushPromises()

    expect(art.switchUrl).not.toHaveBeenCalled()
    expect(art.currentTime).toBe(19)
    expect(art.subtitle.switch).toHaveBeenLastCalledWith('blob:/ep1.en.srt', expect.objectContaining({ type: 'srt' }))
  })

  it('preserves the selected subtitle and off state while revalidating its permissions', async () => {
    mount(VideoPlayerPanel, { props: { player: player({ subtitles: [chinese, tagged] }) }, global })
    await flushPromises()
    const art = lastPlayer()
    let setting = subtitleSetting(art)!
    setting.onSelect(setting.selector[2]!)
    await flushPromises()

    session.sessionKey.value = 'revalidated:2'
    await flushPromises()
    expect(art.subtitle.switch).toHaveBeenLastCalledWith('blob:/ep1.en.srt', expect.anything())

    setting = subtitleSetting(art)!
    setting.onSelect(setting.selector[0]!)
    const subtitleReads = vi.mocked(loadSubtitleBlobUrl).mock.calls.length
    session.sessionKey.value = 'revalidated:3'
    await flushPromises()
    expect(art.subtitle.show).toBe(false)
    expect(vi.mocked(loadSubtitleBlobUrl).mock.calls.length).toBe(subtitleReads)
    expect(art.switchUrl).not.toHaveBeenCalled()
  })

  it('does not reload an episode twice when its source switch overlaps a session check', async () => {
    const wrapper = mount(VideoPlayerPanel, { props: { player: player() }, global })
    await flushPromises()
    const art = lastPlayer()
    await art.play()
    let finishSwitch!: () => void
    art.switchUrl.mockImplementationOnce((url: string) => new Promise<void>(resolve => {
      finishSwitch = () => { art.url = url; resolve() }
    }))

    await wrapper.setProps({ player: player({ sourceUrl: '/ep2.mp4' }) })
    await flushPromises()
    session.sessionKey.value = 'revalidated:2'
    await flushPromises()
    finishSwitch()
    await flushPromises()

    expect(art.url).toBe('/ep2.mp4')
    expect(art.switchUrl.mock.calls.map(call => call[0])).toEqual(['/ep2.mp4'])
    expect(art.playing).toBe(true)
    expect(art.play).toHaveBeenCalledTimes(2)
  })

  it('restores the requested episode after a superseded source switch completes', async () => {
    const wrapper = mount(VideoPlayerPanel, { props: { player: player() }, global })
    await flushPromises()
    const art = lastPlayer()
    await art.play()
    let finishSwitch!: () => void
    art.switchUrl.mockImplementationOnce((url: string) => new Promise<void>(resolve => {
      finishSwitch = () => { art.url = url; resolve() }
    }))

    await wrapper.setProps({ player: player({ sourceUrl: '/ep2.mp4' }) })
    await flushPromises()
    await wrapper.setProps({ player: player() })
    finishSwitch()
    await flushPromises()

    expect(art.url).toBe('/ep1.mp4')
    expect(art.switchUrl.mock.calls.map(call => call[0])).toEqual(['/ep2.mp4', '/ep1.mp4'])
    expect(art.playing).toBe(true)
    expect(art.play).toHaveBeenCalledTimes(2)
  })

  it('removes a revoked source while its previous source switch is still loading', async () => {
    const wrapper = mount(VideoPlayerPanel, { props: { player: player() }, global })
    await flushPromises()
    const art = lastPlayer()
    art.switchUrl.mockImplementationOnce(() => new Promise<void>(() => {}))
    await wrapper.setProps({ player: player({ sourceUrl: '/pending.mp4' }) })
    await flushPromises()
    await wrapper.setProps({ player: player({ sourceUrl: '' }) })
    await flushPromises()

    expect(wrapper.find('.art-video-player').exists()).toBe(false)
    await wrapper.setProps({ player: player({ sourceUrl: '/next.mp4' }) })
    await flushPromises()
    expect(lastPlayer()).not.toBe(art)
    expect(wrapper.find('.art-video-player').exists()).toBe(true)
  })

  it('explains a preview size limit without preventing video playback', async () => {
    vi.mocked(loadSubtitleBlobUrl).mockRejectedValueOnce(new MediaFileLoadError('too-large', 10 * 1024 * 1024))
    const wrapper = mount(VideoPlayerPanel, { props: { player: player({ subtitles: [chinese] }) }, global })
    await flushPromises()
    expect(lastPlayer().notice.show).toContain('10 MiB')
    expect(wrapper.find('[data-testid="video-subtitle-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="video-player-skeleton"]').exists()).toBe(false)
  })

  it('reports subtitle failures through Artplayer and lets the viewer retry from settings', async () => {
    vi.mocked(loadSubtitleBlobUrl).mockRejectedValueOnce(new MediaFileLoadError('unavailable', 10))
    const wrapper = mount(VideoPlayerPanel, { props: { player: player({ subtitles: [chinese] }) }, global })
    await flushPromises()
    const art = lastPlayer()
    expect(art.notice.show).toContain('字幕加载失败')
    expect(wrapper.find('[data-testid="video-subtitle-error"]').exists()).toBe(false)
    expect(art.subtitle.show).toBe(false)

    const setting = subtitleSetting(art)!
    setting.onSelect(setting.selector[1]!)
    await flushPromises()
    expect(art.subtitle.show).toBe(true)
    expect(art.subtitle.switch).toHaveBeenCalledWith('blob:/ep1.zh.ass', expect.anything())
  })

  it('does not let an obsolete subtitle failure overwrite the current player notice', async () => {
    let fail!: (error: Error) => void
    vi.mocked(loadSubtitleBlobUrl).mockImplementationOnce(() => new Promise((_, reject) => { fail = reject }))
    const wrapper = mount(VideoPlayerPanel, { props: { player: player({ subtitles: [chinese] }) }, global })
    await flushPromises()
    const art = lastPlayer()
    await wrapper.setProps({ player: player({ sourceUrl: '/ep2.mp4' }) })
    await flushPromises()
    art.notice.show = 'Current playback notice'
    fail(new MediaFileLoadError('unavailable', 10))
    await flushPromises()

    expect(art.notice.show).toBe('Current playback notice')
    expect(art.subtitle.show).toBe(false)
  })
})
