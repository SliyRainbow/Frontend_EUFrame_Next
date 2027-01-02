/**
 * 滑块胶囊指示器：测量激活项、响应减少动态效果偏好、按需居中滚动、跟踪容器尺寸与清理观察器。
 */
import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref, type VNode } from 'vue'
import {
  usePillIndicator,
  type PillIndicatorRect,
  type UsePillIndicatorOptions,
  type UsePillIndicatorReturn
} from '../../app/composables/ui/usePillIndicator'

interface BoxMetrics {
  left: number
  top: number
  width: number
  height: number
}

interface ContainerMetrics {
  clientWidth?: number
  scrollWidth?: number
  scrollTo?: ReturnType<typeof vi.fn<(options?: ScrollToOptions) => void>> | null
}

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = []
  observed: Element[] = []
  disconnected = false
  constructor(readonly callback: ResizeObserverCallback) {
    FakeResizeObserver.instances.push(this)
  }

  observe(element: Element) {
    this.observed.push(element)
  }

  disconnect() {
    this.disconnected = true
    this.observed = []
  }

  trigger() {
    this.callback([], this as unknown as ResizeObserver)
  }
}

function setElementMetrics(el: HTMLElement, metrics: BoxMetrics) {
  Object.defineProperties(el, {
    offsetLeft: { configurable: true, get: () => metrics.left },
    offsetTop: { configurable: true, get: () => metrics.top },
    offsetWidth: { configurable: true, get: () => metrics.width },
    offsetHeight: { configurable: true, get: () => metrics.height }
  })
}

function setContainerMetrics(el: HTMLElement, metrics: ContainerMetrics) {
  if (metrics.clientWidth !== undefined) {
    Object.defineProperty(el, 'clientWidth', { configurable: true, get: () => metrics.clientWidth })
  }
  if (metrics.scrollWidth !== undefined) {
    Object.defineProperty(el, 'scrollWidth', { configurable: true, get: () => metrics.scrollWidth })
  }
  if (metrics.scrollTo !== undefined) {
    Object.defineProperty(el, 'scrollTo', {
      configurable: true,
      value: metrics.scrollTo === null ? undefined : metrics.scrollTo
    })
  }
}

function stubReducedMotion(matches: boolean) {
  const media = {
    matches,
    addEventListener: vi.fn<(event: string, cb: () => void) => void>(),
    removeEventListener: vi.fn<(event: string, cb: () => void) => void>()
  }
  vi.stubGlobal('matchMedia', vi.fn(() => media))
  return media
}

function mountHarness(config: {
  items: Array<{ id: string, metrics: BoxMetrics }>
  initialActiveId?: string | null
  initialShowContainer?: boolean
  containerMetrics?: ContainerMetrics
  options?: Partial<UsePillIndicatorOptions>
}) {
  const activeId = ref<string | null>(config.initialActiveId ?? config.items[0]?.id ?? null)
  const showContainer = ref(config.initialShowContainer ?? true)
  let indicator!: UsePillIndicatorReturn

  const wrapper = mount(defineComponent({
    setup() {
      const containerRef = ref<HTMLElement | null>(null)
      indicator = usePillIndicator(containerRef, {
        activeSelector: 'button[aria-pressed="true"]',
        ...config.options
      })

      return () => showContainer.value
        ? h('div', {
            ref: containerRef,
            onVnodeMounted: (vnode: VNode) => {
              if (config.containerMetrics) {
                setContainerMetrics(vnode.el as HTMLElement, config.containerMetrics)
              }
            }
          }, config.items.map(item =>
            h('button', {
              'key': item.id,
              'type': 'button',
              'aria-pressed': activeId.value === item.id ? 'true' : 'false',
              'onVnodeMounted': (vnode: VNode) => {
                setElementMetrics(vnode.el as HTMLElement, item.metrics)
              }
            }, item.id)
          ))
        : null
    }
  }))

  return { wrapper, activeId, showContainer, indicator }
}

describe('usePillIndicator', () => {
  const originalResizeObserver = globalThis.ResizeObserver

  beforeEach(() => {
    FakeResizeObserver.instances = []
    globalThis.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver
    stubReducedMotion(false)
  })

  afterEach(() => {
    globalThis.ResizeObserver = originalResizeObserver
    vi.unstubAllGlobals()
  })

  it('measures the active pill on mount without animation and animates subsequent transitions', async () => {
    const { activeId, indicator } = mountHarness({
      items: [
        { id: 'all', metrics: { left: 4, top: 2, width: 64, height: 32 } },
        { id: 'hot', metrics: { left: 76, top: 2, width: 88, height: 32 } }
      ]
    })

    expect(indicator.rect.value).toEqual({ x: 4, y: 2, width: 64, height: 32 })
    expect(indicator.animated.value).toBe(false)
    expect(indicator.style.value).toEqual({
      width: '64px',
      height: '32px',
      transform: 'translate3d(4px, 2px, 0)'
    })

    activeId.value = 'hot'
    await nextTick()
    indicator.sync(true)

    expect(indicator.rect.value).toEqual({ x: 76, y: 2, width: 88, height: 32 })
    expect(indicator.animated.value).toBe(true)
    expect(indicator.style.value).toEqual({
      width: '88px',
      height: '32px',
      transform: 'translate3d(76px, 2px, 0)'
    })
  })

  it('disables animation and uses auto scroll behavior when reduced motion is preferred', async () => {
    stubReducedMotion(true)
    const scrollTo = vi.fn<(options?: ScrollToOptions) => void>()
    const { activeId, indicator } = mountHarness({
      items: [
        { id: 'first', metrics: { left: 0, top: 0, width: 80, height: 32 } },
        { id: 'far', metrics: { left: 320, top: 0, width: 100, height: 32 } }
      ],
      containerMetrics: { clientWidth: 200, scrollWidth: 600, scrollTo },
      options: { scrollActiveIntoView: true }
    })

    expect(scrollTo).not.toHaveBeenCalled()

    activeId.value = 'far'
    await nextTick()
    indicator.sync(true)

    expect(indicator.animated.value).toBe(false)
    expect(scrollTo).toHaveBeenCalledWith({ left: 270, behavior: 'auto' })
  })

  it('smoothly centers overflowing active pills only when scrollActiveIntoView and animate are enabled', async () => {
    const scrollTo = vi.fn<(options?: ScrollToOptions) => void>()
    const { activeId, indicator } = mountHarness({
      items: [
        { id: 'first', metrics: { left: 10, top: 0, width: 60, height: 32 } },
        { id: 'target', metrics: { left: 260, top: 0, width: 80, height: 32 } }
      ],
      containerMetrics: { clientWidth: 200, scrollWidth: 500, scrollTo },
      options: { scrollActiveIntoView: true }
    })

    activeId.value = 'target'
    await nextTick()

    indicator.sync(false)
    expect(scrollTo).not.toHaveBeenCalled()

    indicator.sync(true)
    expect(scrollTo).toHaveBeenCalledTimes(1)
    expect(scrollTo).toHaveBeenCalledWith({ left: 200, behavior: 'smooth' })
  })

  it('does not scroll when scrollActiveIntoView is false, container does not overflow, or scrollTo is missing', async () => {
    const scrollTo = vi.fn<(options?: ScrollToOptions) => void>()
    const noScrollOption = mountHarness({
      items: [
        { id: 'a', metrics: { left: 0, top: 0, width: 60, height: 32 } },
        { id: 'b', metrics: { left: 260, top: 0, width: 80, height: 32 } }
      ],
      containerMetrics: { clientWidth: 200, scrollWidth: 500, scrollTo },
      options: { scrollActiveIntoView: false }
    })
    noScrollOption.activeId.value = 'b'
    await nextTick()
    noScrollOption.indicator.sync(true)
    expect(scrollTo).not.toHaveBeenCalled()

    const noOverflow = mountHarness({
      items: [
        { id: 'a', metrics: { left: 0, top: 0, width: 60, height: 32 } },
        { id: 'b', metrics: { left: 100, top: 0, width: 80, height: 32 } }
      ],
      containerMetrics: { clientWidth: 200, scrollWidth: 200, scrollTo },
      options: { scrollActiveIntoView: true }
    })
    noOverflow.activeId.value = 'b'
    await nextTick()
    noOverflow.indicator.sync(true)
    expect(scrollTo).not.toHaveBeenCalled()

    const missingScrollTo = mountHarness({
      items: [
        { id: 'a', metrics: { left: 0, top: 0, width: 60, height: 32 } },
        { id: 'b', metrics: { left: 260, top: 0, width: 80, height: 32 } }
      ],
      containerMetrics: { clientWidth: 200, scrollWidth: 500, scrollTo: null },
      options: { scrollActiveIntoView: true }
    })
    missingScrollTo.activeId.value = 'b'
    await nextTick()
    expect(() => missingScrollTo.indicator.sync(true)).not.toThrow()
    expect(missingScrollTo.indicator.rect.value).toEqual({ x: 260, y: 0, width: 80, height: 32 })
  })

  it('clears rect and still invokes onSync when active pill is missing or zero-sized', async () => {
    const onSync = vi.fn<(rect: PillIndicatorRect | null) => void>()
    const { activeId, indicator } = mountHarness({
      items: [
        { id: 'visible', metrics: { left: 8, top: 0, width: 50, height: 30 } },
        { id: 'hidden', metrics: { left: 60, top: 0, width: 0, height: 30 } }
      ],
      options: { onSync }
    })

    expect(onSync).toHaveBeenCalledWith({ x: 8, y: 0, width: 50, height: 30 })

    activeId.value = 'hidden'
    await nextTick()
    indicator.sync(true)

    expect(indicator.rect.value).toBeNull()
    expect(indicator.animated.value).toBe(false)
    expect(indicator.style.value).toBeUndefined()
    expect(onSync).toHaveBeenLastCalledWith(null)
  })

  it('observes container resizes, re-observes when container mounts late, and disconnects on unmount', async () => {
    const itemMetrics: BoxMetrics = { left: 12, top: 4, width: 70, height: 32 }
    const { wrapper, showContainer, indicator } = mountHarness({
      items: [{ id: 'only', metrics: itemMetrics }],
      initialShowContainer: false
    })

    expect(indicator.rect.value).toBeNull()
    const observer = FakeResizeObserver.instances[0]!
    expect(observer.observed).toHaveLength(0)

    showContainer.value = true
    await nextTick()

    expect(observer.observed).toHaveLength(1)
    expect(indicator.rect.value).toEqual({ x: 12, y: 4, width: 70, height: 32 })
    expect(indicator.animated.value).toBe(false)

    itemMetrics.left = 24
    itemMetrics.width = 92
    observer.trigger()

    expect(indicator.rect.value).toEqual({ x: 24, y: 4, width: 92, height: 32 })
    expect(indicator.animated.value).toBe(false)

    wrapper.unmount()
    expect(observer.disconnected).toBe(true)
  })

  it('works safely when ResizeObserver is unavailable', () => {
    globalThis.ResizeObserver = undefined as unknown as typeof ResizeObserver

    const { wrapper, indicator } = mountHarness({
      items: [{ id: 'ssr', metrics: { left: 6, top: 2, width: 60, height: 28 } }]
    })

    expect(indicator.rect.value).toEqual({ x: 6, y: 2, width: 60, height: 28 })
    expect(() => wrapper.unmount()).not.toThrow()
  })
})
