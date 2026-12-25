/**
 * 同一个滚动容器里的几个标签各记各的滚动位置。
 *
 * 钉住：切回去过的标签回到原处；没去过的标签不把已吸顶的标签栏滚回去（最多回到吸顶的位置），还没吸顶就不动；
 * 内容还在排版、不够高时接下来几帧里补上；换了人全部忘掉。
 */
import { effectScope } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import { useTabScrollMemory } from '../../app/composables/ui/useTabScrollMemory'

/** 模拟浏览器：scrollTop 不能超过内容允许的最大值 */
function scrollBox(maxScrollTop: number) {
  const element = document.createElement('div')
  const box = { max: maxScrollTop, top: 0 }
  Object.defineProperty(element, 'scrollTop', {
    configurable: true,
    get: () => box.top,
    set: (value: number) => { box.top = Math.max(0, Math.min(value, box.max)) }
  })
  return { element, box }
}

describe('useTabScrollMemory', () => {
  const STUCK = 240

  beforeEach(() => resetNuxtImportMocks())

  // useState 的桩件在用例之间不清空：每个用例用自己的键
  let key = 0
  function memoryFor(element: HTMLElement) {
    return useTabScrollMemory<'a' | 'b'>(`test-tab-scroll-${++key}`, { container: () => element, stuckScrollTop: () => STUCK })
  }

  it('brings a tab back to where it was left', () => {
    const { element } = scrollBox(10_000)
    const memory = memoryFor(element)

    element.scrollTop = 1800
    memory.remember('a')
    element.scrollTop = 600
    memory.remember('b')

    memory.restore('a')
    expect(element.scrollTop).toBe(1800)
    memory.restore('b')
    expect(element.scrollTop).toBe(600)
  })

  it('opens an unvisited tab at the top of its content without scrolling the stuck tab bar away', () => {
    const { element } = scrollBox(10_000)
    const memory = memoryFor(element)

    element.scrollTop = 1800
    memory.restore('b')
    expect(element.scrollTop).toBe(STUCK)

    // 标签栏还没吸顶：原地不动，不把页面往下拽
    element.scrollTop = 100
    memory.restore('a')
    expect(element.scrollTop).toBe(100)
  })

  it('keeps trying for a few frames while the tab is still laying out', () => {
    const frames: FrameRequestCallback[] = []
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.push(callback)
      return frames.length
    })
    const { element, box } = scrollBox(10_000)
    const memory = memoryFor(element)
    element.scrollTop = 1800
    memory.remember('a')

    box.max = 500
    memory.restore('a')
    expect(element.scrollTop).toBe(500)

    box.max = 10_000
    frames.shift()!(0)
    expect(element.scrollTop).toBe(1800)
    expect(frames).toHaveLength(0)
    vi.restoreAllMocks()
  })

  it('forgets every position for the next viewer', () => {
    const { element } = scrollBox(10_000)
    const memory = memoryFor(element)
    element.scrollTop = 1800
    memory.remember('a')

    memory.forget()
    memory.restore('a')

    expect(element.scrollTop).toBe(STUCK)
  })

  it('cancels pending animation frames when the owning effect scope is disposed', () => {
    const cancelSpy = vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => undefined)
    vi.spyOn(globalThis, 'requestAnimationFrame').mockReturnValue(42)
    const { element, box } = scrollBox(10_000)
    const scope = effectScope()
    const memory = scope.run(() => memoryFor(element))!

    element.scrollTop = 1800
    memory.remember('a')
    box.max = 500
    memory.restore('a')

    scope.stop()
    expect(cancelSpy).toHaveBeenCalledWith(42)
    vi.restoreAllMocks()
  })
})
