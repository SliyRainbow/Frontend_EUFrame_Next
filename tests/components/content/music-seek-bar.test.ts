/**
 * 波浪进度条：原生 range 负责交互（拖动中只报位置、松手才跳、键盘与读屏可用），
 * 画面照 AOSP 的节奏：放着的时候波浪先停 60ms 再长满、一直向左流，暂停或拖动时压平，压平后不再逐帧重画；
 * 系统要求减少动态效果时不流动、不过渡；不能拖时没有滑块；宽度量出来之前用百分比画直线。
 */
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import MusicSeekBar from '../../../app/components/content/music/MusicSeekBar.vue'

enableAutoUnmount(afterEach)

const BASE = { position: 70, duration: 200, waving: false, disabled: false, label: '播放进度', valueText: '1:10 / 3:20' }
const CENTER = 20

function numbersOf(d: string): number[] {
  return d.match(/-?\d+(?:\.\d+)?/g)!.map(Number)
}
const ysOf = (d: string) => numbersOf(d).filter((_, index) => index % 2 === 1)
const amplitudeOf = (d: string) => Math.max(...ysOf(d).map(y => Math.abs(y - CENTER)))
const lastXOf = (d: string) => numbersOf(d).at(-2)!

/** happy-dom 不排版：给轨道一个宽度，其余元素 0 */
function layoutTrack(width: number) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const w = this.classList.contains('music-seek__track') ? width : 0
    return { width: w, height: 40, top: 0, left: 0, right: w, bottom: 40, x: 0, y: 0, toJSON: () => ({}) } as DOMRect
  })
}

async function mountBar(props: Partial<typeof BASE> = {}) {
  const wrapper = mount(MusicSeekBar, { props: { ...BASE, ...props } })
  await nextTick()
  return wrapper
}

async function advance(ms: number) {
  vi.advanceTimersByTime(ms)
  await nextTick()
}

describe('MusicSeekBar', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] })
    layoutTrack(400)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('is a native range slider that scrubs while dragging and seeks on release', async () => {
    const wrapper = await mountBar()
    const input = wrapper.get('[data-testid="music-seek"]')
    expect(input.attributes()).toMatchObject({
      type: 'range', min: '0', max: '200', step: '1', 'aria-label': '播放进度', 'aria-valuetext': '1:10 / 3:20'
    })
    expect((input.element as HTMLInputElement).value).toBe('70')

    ;(input.element as HTMLInputElement).value = '90'
    await input.trigger('input')
    expect(wrapper.emitted('scrub')).toEqual([[90]])
    expect(wrapper.emitted('seek')).toBeUndefined()
    await input.trigger('change')
    expect(wrapper.emitted('seek')).toEqual([[90]])
  })

  it('draws the played part from the start of the track to the position, under the handle, with the rest as a faint line', async () => {
    const wrapper = await mountBar()
    const d = wrapper.get('[data-testid="music-seek-wave"]').attributes('d')!
    // 70 / 200 = 35%，轨道 400px → 已播放到 140px
    expect(d.startsWith('M0 ')).toBe(true)
    expect(lastXOf(d)).toBeCloseTo(140, 1)
    expect(wrapper.get('[data-testid="music-seek-handle"]').attributes('x')).toBe('35%')
    expect(wrapper.get('.music-seek__rest').attributes('x1')).toBe('35%')
  })

  it('waves only while playing: grows in after a short pause, flows left, and flattens when stopped', async () => {
    const wrapper = await mountBar()
    const wave = () => wrapper.get('[data-testid="music-seek-wave"]').attributes('d')!
    expect(amplitudeOf(wave())).toBe(0)

    await wrapper.setProps({ waving: true })
    await advance(50)
    expect(amplitudeOf(wave())).toBe(0)
    await advance(1000)
    expect(amplitudeOf(wave())).toBeCloseTo(3, 1)

    const flowing = wave()
    await advance(250)
    expect(wave()).not.toBe(flowing)

    await wrapper.setProps({ waving: false })
    await advance(700)
    expect(amplitudeOf(wave())).toBe(0)
    // 压平以后停止逐帧重画
    const settled = wave()
    await advance(1000)
    expect(wave()).toBe(settled)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('keeps still when the system asks for less motion', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(query => ({
      matches: query.includes('reduce'), media: query, onchange: null,
      addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false
    }) as MediaQueryList)
    const wrapper = await mountBar({ waving: true })
    const wave = () => wrapper.get('[data-testid="music-seek-wave"]').attributes('d')!
    const still = wave()
    expect(amplitudeOf(still)).toBeCloseTo(3, 1)
    await advance(1000)
    expect(wave()).toBe(still)
    expect(vi.getTimerCount()).toBe(0)

    await wrapper.setProps({ waving: false })
    expect(amplitudeOf(wave())).toBe(0)
  })

  it('shows no handle and takes no input when seeking is not available', async () => {
    const wrapper = await mountBar({ position: 0, disabled: true })
    expect(wrapper.get('[data-testid="music-seek"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="music-seek-handle"]').exists()).toBe(false)
    // 还没放：没有已播放的那一段
    expect(wrapper.find('[data-testid="music-seek-wave"]').exists()).toBe(false)
  })

  it('falls back to a straight percentage line before the track width is known', async () => {
    vi.restoreAllMocks()
    layoutTrack(0)
    const wrapper = await mountBar()
    expect(wrapper.find('[data-testid="music-seek-wave"]').exists()).toBe(false)
    expect(wrapper.get('line.music-seek__played').attributes('x2')).toBe('35%')
  })
})
