import { defineComponent, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { useWaterfallGrid } from '../../app/composables/ui/useWaterfallGrid'

describe('useWaterfallGrid', () => {
  let resizeCallback: ResizeObserverCallback | null = null
  let observeSpy: ReturnType<typeof vi.fn<(target: Element) => void>>
  let unobserveSpy: ReturnType<typeof vi.fn<(target: Element) => void>>
  let heights: Map<string, number>
  let heightReadCount = 0
  let clientWidthDescriptor: PropertyDescriptor | undefined
  let offsetHeightDescriptor: PropertyDescriptor | undefined
  let getComputedStyleSpy: ReturnType<typeof vi.spyOn>
  let gridColumns = '200px 200px 200px'
  let gridRowGap = '16px'
  let gridDisplay = 'grid'
  let containerWidth = 640

  beforeEach(() => {
    resizeCallback = null
    observeSpy = vi.fn<(target: Element) => void>()
    unobserveSpy = vi.fn<(target: Element) => void>()
    heightReadCount = 0
    heights = new Map([
      ['0', 120],
      ['1', 120],
      ['2', 120],
      ['3', 120],
      ['4', 120],
      ['5', 120]
    ])
    gridColumns = '200px 200px 200px'
    gridRowGap = '16px'
    gridDisplay = 'grid'
    containerWidth = 640

    clientWidthDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')
    offsetHeightDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      get() {
        return containerWidth
      }
    })
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get(this: HTMLElement) {
        heightReadCount += 1
        return heights.get(this.dataset.card ?? '') ?? 0
      }
    })

    const realGetComputedStyle = window.getComputedStyle.bind(window)
    getComputedStyleSpy = vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element) => {
      const base = realGetComputedStyle(el)
      if ((el as HTMLElement).dataset.grid === 'true') {
        return {
          ...base,
          display: gridDisplay,
          gridTemplateColumns: gridColumns,
          rowGap: gridRowGap
        } as CSSStyleDeclaration
      }
      return {
        ...base,
        display: (el as HTMLElement).dataset.hidden === 'true' ? 'none' : 'block'
      } as CSSStyleDeclaration
    })

    vi.stubGlobal('ResizeObserver', class ResizeObserverMock {
      constructor(cb: ResizeObserverCallback) {
        resizeCallback = cb
      }

      observe(target: Element) {
        observeSpy(target)
      }

      unobserve(target: Element) {
        unobserveSpy(target)
      }

      disconnect() {}
    })
  })

  afterEach(() => {
    getComputedStyleSpy.mockRestore()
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

  const Harness = defineComponent({
    setup() {
      const grid = ref<HTMLElement | null>(null)
      const hiddenSecond = ref(false)
      const { relayout } = useWaterfallGrid(grid)
      return { grid, hiddenSecond, relayout }
    },
    template: `
      <div ref="grid" data-grid="true">
        <div v-for="i in 6" :key="i" :data-card="String(i - 1)" :data-hidden="i === 2 && hiddenSecond ? 'true' : 'false'" />
      </div>
    `
  })

  it('keeps row neighbours unstretched and only pushes down the column below an expanded card', async () => {
    const wrapper = mount(Harness)
    await nextTick()

    const cards = wrapper.findAll<HTMLElement>('[data-card]')
    expect(cards.map(c => c.attributes('style') ?? '')).toEqual(['', '', '', '', '', ''])

    // Card 0 (Row 0, Col 0) expands from 120px to 260px (+140px).
    // Row 0 CSS track grows to 260px, so Row 1 Col 0 naturally sits at 260 + 16 = 276px (transform: ''),
    // while Row 1 Col 1 (Card 4) and Col 2 (Card 5) are pulled up by -140px to stay right below Cards 1 and 2.
    heights.set('0', 260)
    resizeCallback?.([], {} as ResizeObserver)

    expect(cards[0]!.element.style.transform).toBe('')
    expect(cards[1]!.element.style.transform).toBe('')
    expect(cards[2]!.element.style.transform).toBe('')
    expect(cards[3]!.element.style.transform).toBe('')
    expect(cards[4]!.element.style.transform).toBe('translateY(-140px)')
    expect(cards[5]!.element.style.transform).toBe('translateY(-140px)')
    expect(wrapper.get<HTMLElement>('[data-grid]').element.style.marginBottom).toBe('')

    // Collapse Card 0 back to 120px.
    heights.set('0', 120)
    resizeCallback?.([], {} as ResizeObserver)
    expect(cards.every(c => c.element.style.transform === '')).toBe(true)
    wrapper.unmount()
  })

  it('adjusts bottom margin when staggered expansions make CSS grid taller than the tallest column', async () => {
    const wrapper = mount(Harness)
    await nextTick()

    // Row 0 Col 0 is 220px (+100), Row 1 Col 1 is 200px (+80).
    // Natural CSS Grid height = 220 + 16 + 200 = 436.
    // Col 0 height = 220 + 16 + 120 = 356; Col 1 height = 120 + 16 + 200 = 336; Col 2 height = 256.
    // Max column height = 356 -> bottomDelta = 356 - 436 = -80px.
    heights.set('0', 220)
    heights.set('4', 200)
    resizeCallback?.([], {} as ResizeObserver)

    expect(wrapper.get<HTMLElement>('[data-grid]').element.style.marginBottom).toBe('-80px')

    // Single-column layout resets all transforms and bottom margin.
    gridColumns = '320px'
    resizeCallback?.([], {} as ResizeObserver)
    expect(wrapper.get<HTMLElement>('[data-grid]').element.style.marginBottom).toBe('')
    expect(wrapper.findAll<HTMLElement>('[data-card]').every(c => c.element.style.transform === '')).toBe(true)
    wrapper.unmount()
  })

  it('updates column offsets from incremental child ResizeObserver entries without re-querying computed styles', async () => {
    const wrapper = mount(Harness)
    await nextTick()
    const cards = wrapper.findAll<HTMLElement>('[data-card]')
    getComputedStyleSpy.mockClear()

    resizeCallback?.([
      {
        target: cards[1]!.element,
        borderBoxSize: [{ blockSize: 200, inlineSize: 200 }] as unknown as ReadonlyArray<ResizeObserverSize>,
        contentBoxSize: [] as unknown as ReadonlyArray<ResizeObserverSize>,
        devicePixelContentBoxSize: [] as unknown as ReadonlyArray<ResizeObserverSize>,
        contentRect: { height: 200 } as DOMRectReadOnly
      }
    ], {} as ResizeObserver)

    expect(getComputedStyleSpy).not.toHaveBeenCalled()
    expect(cards[3]!.element.style.transform).toBe('translateY(-80px)')
    expect(cards[4]!.element.style.transform).toBe('')
    expect(cards[5]!.element.style.transform).toBe('translateY(-80px)')
    wrapper.unmount()
  })

  function installManualRaf() {
    let nextId = 1
    const callbacks = new Map<number, FrameRequestCallback>()
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      const id = nextId++
      callbacks.set(id, cb)
      return id
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      callbacks.delete(id)
    })
    return {
      flush() {
        const queued = Array.from(callbacks.entries())
        callbacks.clear()
        for (const [, cb] of queued) {
          cb(performance.now())
        }
      },
      pendingCount() {
        return callbacks.size
      }
    }
  }

  function makeResizeEntry(target: Element, height: number, width = 200): ResizeObserverEntry {
    return {
      target,
      borderBoxSize: [{ blockSize: height, inlineSize: width }] as unknown as ReadonlyArray<ResizeObserverSize>,
      contentBoxSize: [] as unknown as ReadonlyArray<ResizeObserverSize>,
      devicePixelContentBoxSize: [] as unknown as ReadonlyArray<ResizeObserverSize>,
      contentRect: { height, width } as DOMRectReadOnly
    }
  }

  function createDynamicHarness(initialIds: string[]) {
    return defineComponent({
      setup() {
        const grid = ref<HTMLElement | null>(null)
        const itemIds = ref<string[]>([...initialIds])
        const { relayout, scheduleRelayout } = useWaterfallGrid(grid)
        return { grid, itemIds, relayout, scheduleRelayout }
      },
      template: `
        <div ref="grid" data-grid="true">
          <div v-for="id in itemIds" :key="id" :data-card="id" />
        </div>
      `
    })
  }

  it('reuses cached heights across multi-page appends so style and height reads scale only with newly appended cards', async () => {
    const raf = installManualRaf()
    const pageSize = 6
    const pageHeights = [200, 120, 160, 140, 180, 120]
    const initialIds = Array.from({ length: pageSize }, (_, idx) => String(idx))
    heights.clear()
    initialIds.forEach((id, idx) => heights.set(id, pageHeights[idx]!))

    const wrapper = mount(createDynamicHarness(initialIds))
    await nextTick()

    const vm = wrapper.vm as unknown as { itemIds: string[] }
    const perPageStyleCalls: number[] = []
    const perPageHeightReads: number[] = []

    for (let page = 1; page <= 4; page++) {
      const nextIds = Array.from({ length: pageSize }, (_, offset) => String(page * pageSize + offset))
      nextIds.forEach((id, offset) => heights.set(id, pageHeights[offset]!))

      getComputedStyleSpy.mockClear()
      heightReadCount = 0

      vm.itemIds = [...vm.itemIds, ...nextIds]
      await nextTick()
      await Promise.resolve()
      raf.flush()

      perPageStyleCalls.push(getComputedStyleSpy.mock.calls.length)
      perPageHeightReads.push(heightReadCount)
    }

    // Each append reads computed style once for the container plus once per newly appended card (1 + K),
    // and reads height only for the K newly appended cards — constant O(K) across pages, not O(N).
    expect(perPageStyleCalls).toEqual([1 + pageSize, 1 + pageSize, 1 + pageSize, 1 + pageSize])
    expect(perPageHeightReads).toEqual([pageSize, pageSize, pageSize, pageSize])

    // Verify exact waterfall transforms across all 30 cards (10 rows of 3 columns).
    // Even rows have heights [200, 120, 160] (rowMax 200 -> col deltas [0, -80, -40]),
    // odd rows have heights [140, 180, 120] (rowMax 180 -> col deltas [-40, 0, -60]).
    const cards = wrapper.findAll<HTMLElement>('[data-card]')
    expect(cards).toHaveLength(30)
    expect(cards[3]!.element.style.transform).toBe('')
    expect(cards[4]!.element.style.transform).toBe('translateY(-80px)')
    expect(cards[5]!.element.style.transform).toBe('translateY(-40px)')
    expect(cards[6]!.element.style.transform).toBe('translateY(-40px)')
    expect(cards[7]!.element.style.transform).toBe('translateY(-80px)')
    expect(cards[8]!.element.style.transform).toBe('translateY(-100px)')

    wrapper.unmount()
  })

  it('processes new-child ResizeObserver entries incrementally without triggering full relayout', async () => {
    const raf = installManualRaf()
    heights.set('0', 220)
    heights.set('1', 120)
    heights.set('2', 120)
    heights.set('3', 120)
    heights.set('4', 120)
    heights.set('5', 120)

    const wrapper = mount(createDynamicHarness(['0', '1', '2', '3', '4', '5']))
    await nextTick()

    const vm = wrapper.vm as unknown as { itemIds: string[] }
    for (let i = 6; i < 12; i++) {
      heights.set(String(i), i === 7 ? 200 : 120)
    }

    getComputedStyleSpy.mockClear()
    heightReadCount = 0

    vm.itemIds = [...vm.itemIds, '6', '7', '8', '9', '10', '11']
    await nextTick()
    await Promise.resolve()
    expect(raf.pendingCount()).toBe(1)

    const cards = wrapper.findAll<HTMLElement>('[data-card]')
    const newEntries = cards.slice(6).map(card =>
      makeResizeEntry(card.element, heights.get(card.element.dataset.card ?? '') ?? 120)
    )
    resizeCallback?.(newEntries, {} as ResizeObserver)

    expect(getComputedStyleSpy).not.toHaveBeenCalled()
    expect(heightReadCount).toBe(0)
    expect(raf.pendingCount()).toBe(0)
    expect(cards[4]!.element.style.transform).toBe('translateY(-100px)')
    expect(cards[9]!.element.style.transform).toBe('translateY(-80px)')
    expect(cards[10]!.element.style.transform).toBe('translateY(-100px)')
    expect(cards[11]!.element.style.transform).toBe('translateY(-180px)')

    wrapper.unmount()
  })

  it('re-measures cards that initially report zero height on the next incremental pass', async () => {
    const raf = installManualRaf()
    const wrapper = mount(createDynamicHarness(['0', '1', '2', '3', '4', '5']))
    await nextTick()

    const vm = wrapper.vm as unknown as { itemIds: string[] }
    heights.set('6', 0)
    heights.set('7', 120)
    heights.set('8', 120)

    vm.itemIds = [...vm.itemIds, '6', '7', '8']
    await nextTick()
    await Promise.resolve()
    raf.flush()

    // Card 6 settles to 240px before the next page append.
    heights.set('6', 240)
    heights.set('9', 120)
    heights.set('10', 120)
    heights.set('11', 120)

    getComputedStyleSpy.mockClear()
    heightReadCount = 0

    vm.itemIds = [...vm.itemIds, '9', '10', '11']
    await nextTick()
    await Promise.resolve()
    raf.flush()

    // Only card 6 (previously 0) and the 3 newly appended cards (9, 10, 11) are measured.
    expect(getComputedStyleSpy).toHaveBeenCalledTimes(1 + 4)
    expect(heightReadCount).toBe(4)

    const cards = wrapper.findAll<HTMLElement>('[data-card]')
    expect(cards[9]!.element.style.transform).toBe('')
    expect(cards[10]!.element.style.transform).toBe('translateY(-120px)')
    expect(cards[11]!.element.style.transform).toBe('translateY(-120px)')
    wrapper.unmount()
  })

  it('evicts removed loading skeletons from observers and caches and recalculates offsets', async () => {
    const raf = installManualRaf()
    heights.set('0', 220)
    heights.set('1', 120)
    heights.set('2', 120)
    heights.set('skel-0', 180)
    heights.set('skel-1', 180)
    heights.set('skel-2', 180)

    const wrapper = mount(createDynamicHarness(['0', '1', '2', 'skel-0', 'skel-1', 'skel-2']))
    await nextTick()

    const skeletonElements = wrapper.findAll<HTMLElement>('[data-card^="skel-"]').map(c => c.element)
    expect(skeletonElements).toHaveLength(3)

    const vm = wrapper.vm as unknown as { itemIds: string[] }
    heights.set('3', 120)
    heights.set('4', 200)
    heights.set('5', 120)

    unobserveSpy.mockClear()
    getComputedStyleSpy.mockClear()
    heightReadCount = 0

    vm.itemIds = ['0', '1', '2', '3', '4', '5']
    await nextTick()
    await Promise.resolve()
    raf.flush()

    expect(unobserveSpy).toHaveBeenCalledTimes(3)
    for (const skel of skeletonElements) {
      expect(unobserveSpy).toHaveBeenCalledWith(skel)
    }
    // Existing real cards 0..2 stay cached; only newly appended 3..5 are measured.
    expect(getComputedStyleSpy).toHaveBeenCalledTimes(1 + 3)
    expect(heightReadCount).toBe(3)
    expect(wrapper.get<HTMLElement>('[data-grid]').element.style.marginBottom).toBe('-80px')

    // Removing trailing items with only a container ResizeObserver entry recalculates offsets immediately.
    const gridEl = wrapper.get<HTMLElement>('[data-grid]').element
    vm.itemIds = ['0', '1', '2']
    await nextTick()
    await Promise.resolve()
    resizeCallback?.([makeResizeEntry(gridEl, 220, containerWidth)], {} as ResizeObserver)

    expect(gridEl.style.marginBottom).toBe('')
    expect(wrapper.findAll<HTMLElement>('[data-card]').every(c => c.element.style.transform === '')).toBe(true)
    wrapper.unmount()
  })

  it('triggers full re-measurement on container resize, column count change, rowGap change, empty ResizeObserver callback, and imperative relayout', async () => {
    const wrapper = mount(Harness)
    await nextTick()

    const gridEl = wrapper.get<HTMLElement>('[data-grid]').element
    const cards = wrapper.findAll<HTMLElement>('[data-card]')
    const vm = wrapper.vm as unknown as { relayout: () => void }

    // 1. Container width resize >= 0.5px
    getComputedStyleSpy.mockClear()
    heightReadCount = 0
    containerWidth = 720
    heights.set('0', 220)
    resizeCallback?.([makeResizeEntry(gridEl, 360, 720)], {} as ResizeObserver)
    expect(heightReadCount).toBe(6)
    expect(cards[4]!.element.style.transform).toBe('translateY(-100px)')

    // 2. Column count change
    getComputedStyleSpy.mockClear()
    heightReadCount = 0
    gridColumns = '320px 320px'
    resizeCallback?.([makeResizeEntry(gridEl, 500, 720)], {} as ResizeObserver)
    expect(heightReadCount).toBe(6)
    expect(cards[2]!.element.style.transform).toBe('')
    expect(cards[3]!.element.style.transform).toBe('translateY(-100px)')

    // 3. rowGap change (back to 3 columns, staggered row heights, rowGap 16px -> 32px)
    gridColumns = '200px 200px 200px'
    heights.set('0', 220)
    heights.set('4', 200)
    resizeCallback?.([makeResizeEntry(gridEl, 436, 720)], {} as ResizeObserver)
    expect(gridEl.style.marginBottom).toBe('-80px')

    getComputedStyleSpy.mockClear()
    heightReadCount = 0
    gridRowGap = '32px'
    resizeCallback?.([makeResizeEntry(gridEl, 452, 720)], {} as ResizeObserver)
    expect(heightReadCount).toBe(6)
    expect(gridEl.style.marginBottom).toBe('-80px')

    // 4. Empty ResizeObserver callback
    getComputedStyleSpy.mockClear()
    heightReadCount = 0
    heights.set('0', 120)
    heights.set('4', 120)
    resizeCallback?.([], {} as ResizeObserver)
    expect(heightReadCount).toBe(6)
    expect(gridEl.style.marginBottom).toBe('')

    // 5. Imperative relayout()
    getComputedStyleSpy.mockClear()
    heightReadCount = 0
    vm.relayout()
    expect(getComputedStyleSpy).toHaveBeenCalledTimes(1 + 6)
    expect(heightReadCount).toBe(6)

    wrapper.unmount()
  })

  it('falls back to full measurement when ResizeObserver is unavailable', async () => {
    const raf = installManualRaf()
    vi.stubGlobal('ResizeObserver', undefined)

    const wrapper = mount(createDynamicHarness(['0', '1', '2', '3', '4', '5']))
    await nextTick()

    const vm = wrapper.vm as unknown as { itemIds: string[] }
    heights.set('0', 220)
    heights.set('6', 120)
    heights.set('7', 120)
    heights.set('8', 120)

    getComputedStyleSpy.mockClear()
    heightReadCount = 0

    vm.itemIds = [...vm.itemIds, '6', '7', '8']
    await nextTick()
    await Promise.resolve()
    raf.flush()

    expect(getComputedStyleSpy).toHaveBeenCalledTimes(1 + 9)
    expect(heightReadCount).toBe(9)
    const cards = wrapper.findAll<HTMLElement>('[data-card]')
    expect(cards[4]!.element.style.transform).toBe('translateY(-100px)')
    wrapper.unmount()
  })
})
