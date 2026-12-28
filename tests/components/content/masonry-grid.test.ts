import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import MasonryGrid from '../../../app/components/content/common/MasonryGrid.vue'

describe('MasonryGrid', () => {
  let width = 0
  let resizeCallback: ResizeObserverCallback | null = null
  let rafQueue: FrameRequestCallback[] = []
  let clientWidthDescriptor: PropertyDescriptor | undefined
  let offsetHeightDescriptor: PropertyDescriptor | undefined
  let heights: Map<string, number>

  beforeEach(() => {
    width = 0
    resizeCallback = null
    rafQueue = []
    heights = new Map()

    clientWidthDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')
    offsetHeightDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      get: () => width
    })
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get(this: HTMLElement) {
        return this.hasAttribute('data-masonry-cell') ? heights.get(this.dataset.masonryCell!) ?? 100 : 0
      }
    })

    vi.stubGlobal('CSS', undefined)
    vi.stubGlobal('requestAnimationFrame', vi.fn((callback: FrameRequestCallback) => {
      rafQueue.push(callback)
      return rafQueue.length
    }))
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    vi.stubGlobal('ResizeObserver', class ResizeObserverMock {
      constructor(callback: ResizeObserverCallback) {
        resizeCallback = callback
      }

      observe() {}
      disconnect() {}
      unobserve() {}
    })
  })

  afterEach(() => {
    if (clientWidthDescriptor) {
      Object.defineProperty(HTMLElement.prototype, 'clientWidth', clientWidthDescriptor)
    } else {
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth
    }
    if (offsetHeightDescriptor) {
      Object.defineProperty(HTMLElement.prototype, 'offsetHeight', offsetHeightDescriptor)
    } else {
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).offsetHeight
    }
    vi.unstubAllGlobals()
  })

  async function settleVue() {
    await nextTick()
    await flushPromises()
  }

  async function runOneFrame() {
    const callback = rafQueue.shift()
    expect(callback).toBeDefined()
    callback!(performance.now())
    await settleVue()
  }

  async function runAllFrames() {
    let count = 0
    while (rafQueue.length > 0) {
      if (++count > 20) throw new Error('MasonryGrid kept scheduling animation frames')
      await runOneFrame()
    }
  }

  function notifyResize(entries: ResizeObserverEntry[] = []) {
    expect(resizeCallback).not.toBeNull()
    resizeCallback!(entries, {} as ResizeObserver)
  }

  function mountGrid(items: Array<{ id: string | number }> = [{ id: 1 }, { id: 2 }]) {
    return mount(MasonryGrid, {
      props: {
        items,
        gap: 8,
        columnBreakpoints: [
          { minWidth: 800, columns: 4 },
          { minWidth: 0, columns: 2 }
        ]
      },
      slots: {
        default: '<div>card</div>'
      }
    })
  }

  it('emits layout-ready once only after a nonzero measured layout is written and primed', async () => {
    const wrapper = mountGrid()
    await settleVue()

    const grid = wrapper.get('[data-testid="masonry-grid"]')
    expect(grid.attributes('data-layout-ready')).toBe('false')
    expect(grid.attributes('style')).toContain('height: 0px')
    expect(wrapper.emitted('layout-ready')).toBeUndefined()

    width = 400
    notifyResize()
    await runOneFrame()

    expect(grid.attributes('style')).toContain('height: 100px')
    expect(wrapper.findAll('[data-masonry-cell]')[0]!.attributes('style')).toContain('width: 196px')
    expect(wrapper.findAll('.is-primed')).toHaveLength(0)
    expect(grid.attributes('data-layout-ready')).toBe('false')
    expect(wrapper.emitted('layout-ready')).toBeUndefined()

    await runAllFrames()

    expect(wrapper.findAll('.is-primed')).toHaveLength(2)
    expect(grid.attributes('data-layout-ready')).toBe('true')
    expect(wrapper.emitted('layout-ready')).toHaveLength(1)

    await wrapper.setProps({ items: [{ id: 1 }, { id: 2 }, { id: 3 }] })
    await settleVue()
    await runAllFrames()
    expect(wrapper.findAll('.is-primed')).toHaveLength(3)
    expect(grid.attributes('style')).toContain('height: 208px')
    expect(wrapper.emitted('layout-ready')).toHaveLength(1)
  })

  it('ignores container-height-only and unchanged size notifications', async () => {
    width = 400
    mountGrid()
    await settleVue()
    await runAllFrames()

    expect(rafQueue).toHaveLength(0)
    notifyResize([{} as ResizeObserverEntry])
    notifyResize([{} as ResizeObserverEntry])

    expect(rafQueue).toHaveLength(0)
  })

  it('coalesces a changed width into one queued layout', async () => {
    width = 400
    const wrapper = mountGrid()
    await settleVue()
    await runAllFrames()

    width = 600
    notifyResize()
    notifyResize()

    expect(rafQueue).toHaveLength(1)
    await runAllFrames()
    expect(wrapper.findAll('[data-masonry-cell]')[0]!.attributes('style')).toContain('width: 296px')
  })

  it('relayouts item replacements at the same width', async () => {
    width = 400
    const wrapper = mountGrid()
    await settleVue()
    await runAllFrames()

    await wrapper.setProps({ items: [{ id: 1 }, { id: 2 }, { id: 3 }] })
    await settleVue()

    expect(rafQueue).toHaveLength(1)
    await runAllFrames()
    expect(wrapper.findAll('[data-masonry-cell]')).toHaveLength(3)
    expect(wrapper.get('[data-testid="masonry-grid"]').attributes('style')).toContain('height: 208px')
  })

  it('reflows expanded and collapsed cards in the same column without stretching or shifting sibling columns', async () => {
    width = 400
    const wrapper = mountGrid([{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }])
    await settleVue()
    await runAllFrames()
    const first = wrapper.get('[data-masonry-cell="1"]').element
    const changed = [{ target: first } as ResizeObserverEntry]

    heights.set('1', 240)
    notifyResize(changed)
    notifyResize(changed)
    expect(rafQueue).toHaveLength(1)
    await runAllFrames()
    expect(wrapper.get('[data-masonry-cell="2"]').attributes('style')).toContain('left: 204px')
    expect(wrapper.get('[data-masonry-cell="2"]').attributes('style')).toContain('top: 0px')
    expect(wrapper.get('[data-masonry-cell="3"]').attributes('style')).toContain('left: 0px')
    expect(wrapper.get('[data-masonry-cell="3"]').attributes('style')).toContain('top: 248px')
    expect(wrapper.get('[data-masonry-cell="4"]').attributes('style')).toContain('left: 204px')
    expect(wrapper.get('[data-masonry-cell="4"]').attributes('style')).toContain('top: 108px')
    expect(wrapper.get('[data-testid="masonry-grid"]').attributes('style')).toContain('height: 348px')
    notifyResize(changed)
    expect(rafQueue).toHaveLength(0)

    heights.set('1', 100)
    notifyResize(changed)
    await runAllFrames()
    expect(wrapper.get('[data-masonry-cell="3"]').attributes('style')).toContain('left: 0px')
    expect(wrapper.get('[data-masonry-cell="3"]').attributes('style')).toContain('top: 108px')
    expect(wrapper.get('[data-masonry-cell="4"]').attributes('style')).toContain('top: 108px')
    expect(wrapper.get('[data-testid="masonry-grid"]').attributes('style')).toContain('height: 208px')
    expect(wrapper.emitted('layout-ready')).toHaveLength(1)

    await wrapper.setProps({ items: [{ id: 2 }, { id: 3 }, { id: 4 }] })
    await settleVue()
    await runAllFrames()
    heights.set('1', 300)
    notifyResize(changed)
    expect(rafQueue).toHaveLength(0)
    wrapper.unmount()
  })

  it('measures special-character IDs through direct refs without CSS.escape', async () => {
    width = 400
    const wrapper = mountGrid([{ id: 'card"]:#/with spaces' }, { id: 'plain' }])
    await settleVue()
    await runAllFrames()

    const specialCell = wrapper.findAll('[data-masonry-cell]').find(cell => cell.attributes('data-masonry-cell') === 'card"]:#/with spaces')
    expect(specialCell?.classes()).toContain('is-primed')
    expect(wrapper.get('[data-testid="masonry-grid"]').attributes('style')).toContain('height: 100px')
    expect(wrapper.emitted('layout-ready')).toHaveLength(1)
  })

  it('does not let a stale breakpoint run emit layout-ready', async () => {
    width = 500
    const wrapper = mountGrid()
    await settleVue()

    // The 2-column run has queued its priming frame. A width change must invalidate it
    // immediately, before the replacement 4-column layout frame runs.
    expect(rafQueue).toHaveLength(1)
    width = 900
    notifyResize()
    expect(rafQueue).toHaveLength(2)

    await runOneFrame()
    expect(wrapper.emitted('layout-ready')).toBeUndefined()
    expect(wrapper.findAll('.is-primed')).toHaveLength(0)

    await runAllFrames()
    expect(wrapper.findAll('[data-masonry-cell]')[0]!.attributes('style')).toContain('width: 219px')
    expect(wrapper.emitted('layout-ready')).toHaveLength(1)
  })

  it('recomputes column assignments when reshuffle reorders existing ids while keeping columns sticky on append', async () => {
    width = 500
    heights.set('1', 120)
    heights.set('2', 140)
    const wrapper = mountGrid([{ id: 1 }, { id: 2 }])
    await settleVue()
    await runAllFrames()

    expect(wrapper.get('[data-masonry-cell="1"]').attributes('style')).toContain('left: 0px')
    expect(wrapper.get('[data-masonry-cell="2"]').attributes('style')).toContain('left: 254px')

    // 追加分页数据保持已有卡片所在列不变
    await wrapper.setProps({ items: [{ id: 1 }, { id: 2 }, { id: 3 }] })
    await settleVue()
    await runAllFrames()
    expect(wrapper.get('[data-masonry-cell="1"]').attributes('style')).toContain('left: 0px')
    expect(wrapper.get('[data-masonry-cell="2"]').attributes('style')).toContain('left: 254px')

    // 换一换仅打乱同一批 ID 顺序（无元素删除）：重新按新顺序分配列，首项回到第 0 列
    await wrapper.setProps({ items: [{ id: 2 }, { id: 1 }] })
    await settleVue()
    await runAllFrames()
    expect(wrapper.get('[data-masonry-cell="2"]').attributes('style')).toContain('left: 0px')
    expect(wrapper.get('[data-masonry-cell="1"]').attributes('style')).toContain('left: 254px')
  })

  it('measures only newly appended cards across 10 sequential 20-item pages (200 reads instead of 1,100)', async () => {
    width = 1000
    const offsetHeightSpy = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
    const items = Array.from({ length: 20 }, (_, i) => ({ id: i + 1 }))
    for (let i = 1; i <= 200; i++) {
      heights.set(String(i), 120 + (i % 5) * 20)
    }

    const wrapper = mountGrid(items)
    await settleVue()
    await runAllFrames()

    expect(offsetHeightSpy).toHaveBeenCalledTimes(20)
    let cumulativeReads = offsetHeightSpy.mock.calls.length

    for (let page = 2; page <= 10; page++) {
      const nextItems = Array.from({ length: page * 20 }, (_, i) => ({ id: i + 1 }))
      const readsBeforeAppend = offsetHeightSpy.mock.calls.length

      await wrapper.setProps({ items: nextItems })
      await settleVue()
      await runAllFrames()

      const readsForPage = offsetHeightSpy.mock.calls.length - readsBeforeAppend
      expect(readsForPage).toBe(20)
      cumulativeReads = offsetHeightSpy.mock.calls.length
    }

    expect(cumulativeReads).toBe(200)
    expect(wrapper.findAll('[data-masonry-cell]')).toHaveLength(200)
    expect(wrapper.findAll('.is-primed')).toHaveLength(200)
  })

  it('measures only newly mounted cells when appending 6 _skel_ loadMore items and replacing them with 20 real items', async () => {
    width = 1000
    const offsetHeightSpy = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
    const initialItems = Array.from({ length: 20 }, (_, i) => ({ id: i + 1 }))
    const wrapper = mountGrid(initialItems)
    await settleVue()
    await runAllFrames()

    expect(offsetHeightSpy).toHaveBeenCalledTimes(20)
    offsetHeightSpy.mockClear()

    // Append 6 loadMore skeleton items
    const skelItems = Array.from({ length: 6 }, (_, i) => ({ id: `__recommended_skel_${i}` }))
    await wrapper.setProps({ items: [...initialItems, ...skelItems] })
    await settleVue()
    await runAllFrames()

    expect(offsetHeightSpy).toHaveBeenCalledTimes(6)
    offsetHeightSpy.mockClear()

    // Replace the 6 skeleton items with 20 real items
    const nextRealItems = Array.from({ length: 20 }, (_, i) => ({ id: i + 21 }))
    await wrapper.setProps({ items: [...initialItems, ...nextRealItems] })
    await settleVue()
    await runAllFrames()

    expect(offsetHeightSpy).toHaveBeenCalledTimes(20)
    expect(wrapper.findAll('[data-masonry-cell]')).toHaveLength(40)
    expect(wrapper.findAll('.is-primed')).toHaveLength(40)
  })

  it('reflows via ResizeObserver cached height without re-reading unchanged sibling cards', async () => {
    width = 400
    const offsetHeightSpy = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
    const wrapper = mountGrid([{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }])
    await settleVue()
    await runAllFrames()

    expect(offsetHeightSpy).toHaveBeenCalledTimes(4)
    offsetHeightSpy.mockClear()

    const first = wrapper.get('[data-masonry-cell="1"]').element
    heights.set('1', 260)
    notifyResize([{
      target: first,
      borderBoxSize: [{ blockSize: 260, inlineSize: 196 }]
    } as unknown as ResizeObserverEntry])
    await runAllFrames()

    // borderBoxSize updated measuredHeights directly; relayout reuses cached heights for all 4 cards
    expect(offsetHeightSpy).toHaveBeenCalledTimes(0)
    expect(wrapper.get('[data-masonry-cell="3"]').attributes('style')).toContain('top: 268px')
    expect(wrapper.get('[data-masonry-cell="4"]').attributes('style')).toContain('top: 108px')
    expect(wrapper.get('[data-testid="masonry-grid"]').attributes('style')).toContain('height: 368px')
  })

  it('triggers full re-measurement on container width resize within the same breakpoint, across breakpoints, and on gap change', async () => {
    width = 400
    const offsetHeightSpy = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
    const wrapper = mountGrid([{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }])
    await settleVue()
    await runAllFrames()
    expect(offsetHeightSpy).toHaveBeenCalledTimes(4)
    offsetHeightSpy.mockClear()

    // Same 2-column breakpoint, wider container -> colWidth changes, must re-measure all 4 cells
    width = 600
    heights.set('1', 150)
    heights.set('2', 160)
    heights.set('3', 170)
    heights.set('4', 180)
    notifyResize()
    await runAllFrames()

    expect(offsetHeightSpy).toHaveBeenCalledTimes(4)
    expect(wrapper.get('[data-masonry-cell="1"]').attributes('style')).toContain('width: 296px')
    expect(wrapper.get('[data-masonry-cell="3"]').attributes('style')).toContain('top: 158px')
    offsetHeightSpy.mockClear()

    // Across breakpoint (2 cols -> 4 cols) -> must re-measure all 4 cells
    width = 900
    heights.set('1', 90)
    heights.set('2', 95)
    heights.set('3', 100)
    heights.set('4', 105)
    notifyResize()
    await runAllFrames()

    expect(offsetHeightSpy).toHaveBeenCalledTimes(4)
    expect(wrapper.get('[data-masonry-cell="1"]').attributes('style')).toContain('width: 219px')
    expect(wrapper.get('[data-testid="masonry-grid"]').attributes('style')).toContain('height: 105px')
    offsetHeightSpy.mockClear()

    // Gap change at unchanged container width -> colWidth changes, must re-measure all 4 cells
    await wrapper.setProps({ gap: 16 })
    await settleVue()
    await runAllFrames()

    expect(offsetHeightSpy).toHaveBeenCalledTimes(4)
    expect(wrapper.get('[data-masonry-cell="1"]').attributes('style')).toContain('width: 213px')
  })

  it('falls back to full synchronous DOM measurement when ResizeObserver is unavailable', async () => {
    vi.stubGlobal('ResizeObserver', undefined)
    width = 400
    const offsetHeightSpy = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
    const wrapper = mountGrid([{ id: 1 }, { id: 2 }])
    await settleVue()
    await runAllFrames()

    expect(offsetHeightSpy).toHaveBeenCalledTimes(2)
    offsetHeightSpy.mockClear()

    heights.set('1', 180)
    await wrapper.setProps({ items: [{ id: 1 }, { id: 2 }, { id: 3 }] })
    await settleVue()
    await runAllFrames()

    // Without ResizeObserver, all 3 items are re-measured synchronously
    expect(offsetHeightSpy).toHaveBeenCalledTimes(3)
    expect(wrapper.get('[data-masonry-cell="3"]').attributes('style')).toContain('top: 108px')
    expect(wrapper.get('[data-testid="masonry-grid"]').attributes('style')).toContain('height: 208px')
  })
})
