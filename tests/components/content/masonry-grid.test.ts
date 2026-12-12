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
})
