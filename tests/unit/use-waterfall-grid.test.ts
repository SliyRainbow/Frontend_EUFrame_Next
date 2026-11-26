import { defineComponent, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { useWaterfallGrid } from '../../app/composables/ui/useWaterfallGrid'

describe('useWaterfallGrid', () => {
  let resizeCallback: ResizeObserverCallback | null = null
  let heights: Map<string, number>
  let clientWidthDescriptor: PropertyDescriptor | undefined
  let offsetHeightDescriptor: PropertyDescriptor | undefined
  let getComputedStyleSpy: ReturnType<typeof vi.spyOn>
  let gridColumns = '200px 200px 200px'
  let gridDisplay = 'grid'
  let containerWidth = 640

  beforeEach(() => {
    resizeCallback = null
    heights = new Map([
      ['0', 120],
      ['1', 120],
      ['2', 120],
      ['3', 120],
      ['4', 120],
      ['5', 120]
    ])
    gridColumns = '200px 200px 200px'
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
          rowGap: '16px'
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
      observe() {}
      unobserve() {}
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
})
