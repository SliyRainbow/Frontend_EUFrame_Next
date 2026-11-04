/**
 * 播放器的字幕与预览模式：开播挂上第一条字幕，设置里可以关掉或切换（作者填的名称按原文显示）；
 * 换集时在同一个播放器里换上那一集的字幕，那一集没有就收起；审核台的预览不带弹幕、浮窗，也不接着上次的位置播。
 * 字幕由本页带着 cookie 取下来再交给播放器（片源与字幕可能在媒体网关上），卸载时释放。
 */
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import VideoPlayerPanel from '../../../app/components/content/detail/VideoPlayerPanel.vue'
import type { VideoPlayerDTO, VideoPlayerSubtitle } from '../../../app/features/content/model/video-detail'

// 播放器是异步加载的：测试结束就卸载，晚到的加载见到已卸载会直接放弃，不会在桩件撤掉后去跑真的播放器
enableAutoUnmount(afterEach)

// 播放器拿到的是本页取下来的字幕（真正的取法见 tests/unit/media-file.test.ts），这里换成看得出原地址的 blob 地址
vi.mock('../../../app/utils/media-file', async importOriginal => ({
  ...await importOriginal<typeof import('../../../app/utils/media-file')>(),
  loadSubtitleBlobUrl: vi.fn(async (url: string) => `blob:${url}`)
}))

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' } } }

interface SubtitleChoice { html: string, subtitleIndex: number }
interface SubtitleSetting { selector: SubtitleChoice[], onSelect: (item: SubtitleChoice) => string }
interface MockArtplayer {
  option: {
    subtitle?: Record<string, unknown>, plugins?: unknown[], autoMini?: boolean, autoPlayback?: boolean
    moreVideoAttr?: Record<string, unknown>, contextmenu?: Array<{ html: string }>
  }
  poster: string
  subtitle: { show: boolean, switch: ReturnType<typeof vi.fn> }
  setting: { find: (name: string) => unknown }
  switchUrl: ReturnType<typeof vi.fn>
}

const lastPlayer = () => (globalThis as Record<string, unknown>).__lastMockArtplayer as MockArtplayer
const subtitleSetting = (art: MockArtplayer) => art.setting.find('subtitle') as SubtitleSetting | undefined

function player(overrides: Partial<VideoPlayerDTO> = {}): VideoPlayerDTO {
  return { provider: 'artplayer', sourceUrl: '/ep1.mp4', posterUrl: '/poster1.jpg', duration: '01:00', danmakuCount: 0, subtitles: [], ...overrides }
}

const chinese: VideoPlayerSubtitle = { url: '/ep1.zh.ass', type: 'ass', label: '中文' }
const tagged: VideoPlayerSubtitle = { url: '/ep1.en.srt', type: 'srt', label: '<b>English</b>' }

describe('VideoPlayerPanel subtitles', () => {
  it('shows the first subtitle when playback starts and lists every one under settings', async () => {
    mount(VideoPlayerPanel, { props: { player: player({ subtitles: [chinese, tagged] }) }, global })
    await flushPromises()

    const art = lastPlayer()
    expect(art.option.subtitle).toMatchObject({ url: 'blob:/ep1.zh.ass', type: 'ass', escape: true })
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

  it('previews without danmaku, the floating mini player or resuming from last time', async () => {
    const wrapper = mount(VideoPlayerPanel, { props: { player: player(), preview: true }, global })
    await flushPromises()

    expect(wrapper.find('[data-testid="danmaku-input-bar"]').exists()).toBe(false)
    expect(lastPlayer().option).toMatchObject({ plugins: [], autoMini: false, autoPlayback: false })
  })
})
