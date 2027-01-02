import { mount } from '@vue/test-utils'
import { createSSRApp, defineComponent, nextTick, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  useAppContentScrollSync,
  type AppContentScrollSyncAttachContext
} from '../../app/composables/ui/useAppContentScrollSync'

function createManualRaf() {
  let nextId = 1
  const pending = new Map<number, FrameRequestCallback>()
  const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
    const id = nextId++
    pending.set(id, cb)
    return id
  })
  const cafSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id: number) => {
    pending.delete(id)
  })
  function flushFrame(ts = 16) {
    const callbacks = [...pending.values()]
    pending.clear()
    for (const cb of callbacks) cb(ts)
  }
  return { rafSpy, cafSpy, pending, flushFrame }
}

class MockResizeObserver implements ResizeObserver {
  static instances: MockResizeObserver[] = []
  readonly observed = new Set<Element>()
  disconnected = false
  private readonly callback: ResizeObserverCallback

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback
    MockResizeObserver.instances.push(this)
  }

  observe(target: Element) {
    this.observed.add(target)
  }

  unobserve(target: Element) {
    this.observed.delete(target)
  }

  disconnect() {
    this.disconnected = true
    this.observed.clear()
  }

  trigger() {
    this.callback([], this)
  }
}

afterEach(() => {
  MockResizeObserver.instances = []
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('useAppContentScrollSync', () => {
  it('binds scroller, observes scroller and target, coalesces scroll rAF, and tears down on unmount', () => {
    vi.stubGlobal('ResizeObserver', MockResizeObserver)
    const { rafSpy, cafSpy, pending, flushFrame } = createManualRaf()

    const events: string[] = []
    let lastAttach: AppContentScrollSyncAttachContext | null = null

    const onSync = vi.fn((refreshGeometry: boolean) => {
      events.push(`sync:${refreshGeometry}`)
    })
    const onAttach = vi.fn((ctx: AppContentScrollSyncAttachContext) => {
      lastAttach = ctx
      events.push('attach')
    })
    const onDetach = vi.fn(() => {
      events.push('detach')
    })

    const Host = defineComponent({
      setup() {
        const targetRef = ref<HTMLElement | null>(null)
        const syncApi = useAppContentScrollSync(targetRef, { onSync, onAttach, onDetach })
        return { targetRef, ...syncApi }
      },
      template: `
        <main data-testid="app-content">
          <div ref="targetRef" data-testid="target" />
        </main>
      `
    })

    const wrapper = mount(Host, { attachTo: document.body })
    const main = wrapper.get('[data-testid="app-content"]').element as HTMLElement
    const target = wrapper.get('[data-testid="target"]').element as HTMLElement

    expect(wrapper.vm.getScroller()).toBe(main)
    expect(lastAttach).toEqual({
      target,
      scroller: main,
      resizeObserver: MockResizeObserver.instances[0]
    })
    expect(events).toEqual(['detach', 'attach', 'sync:true'])
    expect(MockResizeObserver.instances).toHaveLength(1)
    expect(MockResizeObserver.instances[0]?.observed.has(main)).toBe(true)
    expect(MockResizeObserver.instances[0]?.observed.has(target)).toBe(true)

    // Coalesce multiple scroll events into a single rAF callback per frame
    onSync.mockClear()
    rafSpy.mockClear()
    for (let i = 0; i < 10; i++) {
      main.dispatchEvent(new Event('scroll'))
    }
    expect(rafSpy).toHaveBeenCalledTimes(1)
    expect(onSync).not.toHaveBeenCalled()

    flushFrame()
    expect(onSync).toHaveBeenCalledTimes(1)
    expect(onSync).toHaveBeenCalledWith(false)

    // Explicit cancelScrollRaf cancels pending frame
    onSync.mockClear()
    main.dispatchEvent(new Event('scroll'))
    expect(pending.size).toBe(1)
    wrapper.vm.cancelScrollRaf()
    expect(cafSpy).toHaveBeenCalledTimes(1)
    expect(pending.size).toBe(0)
    flushFrame()
    expect(onSync).not.toHaveBeenCalled()

    // Window resize and ResizeObserver schedule rAF-coalesced onSync(true)
    window.dispatchEvent(new Event('resize'))
    expect(onSync).not.toHaveBeenCalled()
    flushFrame()
    expect(onSync).toHaveBeenCalledTimes(1)
    expect(onSync).toHaveBeenCalledWith(true)

    onSync.mockClear()
    MockResizeObserver.instances[0]?.trigger()
    expect(onSync).not.toHaveBeenCalled()
    flushFrame()
    expect(onSync).toHaveBeenCalledTimes(1)
    expect(onSync).toHaveBeenCalledWith(true)

    // Schedule rAF and unmount to verify full cleanup
    onSync.mockClear()
    onDetach.mockClear()
    main.dispatchEvent(new Event('scroll'))
    expect(pending.size).toBe(1)

    wrapper.unmount()
    expect(pending.size).toBe(0)
    expect(onDetach).toHaveBeenCalledTimes(1)
    expect(MockResizeObserver.instances[0]?.disconnected).toBe(true)
    expect(wrapper.vm.getScroller()).toBeNull()

    // Post-unmount scroll and resize events no longer trigger onSync
    main.dispatchEvent(new Event('scroll'))
    window.dispatchEvent(new Event('resize'))
    flushFrame()
    expect(onSync).not.toHaveBeenCalled()
  })

  it('falls back to synchronous onSync(false) when requestAnimationFrame is unavailable', () => {
    const originalRaf = window.requestAnimationFrame
    Object.defineProperty(window, 'requestAnimationFrame', {
      configurable: true,
      writable: true,
      value: undefined
    })

    const onSync = vi.fn()
    const Host = defineComponent({
      setup() {
        const targetRef = ref<HTMLElement | null>(null)
        useAppContentScrollSync(targetRef, { onSync })
        return { targetRef }
      },
      template: `
        <main data-testid="app-content">
          <div ref="targetRef" />
        </main>
      `
    })

    try {
      const wrapper = mount(Host, { attachTo: document.body })
      const main = wrapper.get('[data-testid="app-content"]').element as HTMLElement
      onSync.mockClear()

      main.dispatchEvent(new Event('scroll'))
      expect(onSync).toHaveBeenCalledTimes(1)
      expect(onSync).toHaveBeenCalledWith(false)

      onSync.mockClear()
      window.dispatchEvent(new Event('resize'))
      expect(onSync).toHaveBeenCalledTimes(1)
      expect(onSync).toHaveBeenCalledWith(true)

      wrapper.unmount()
    } finally {
      Object.defineProperty(window, 'requestAnimationFrame', {
        configurable: true,
        writable: true,
        value: originalRaf
      })
    }
  })

  it('detaches old bindings and re-attaches when targetRef changes', async () => {
    vi.stubGlobal('ResizeObserver', MockResizeObserver)
    const { flushFrame } = createManualRaf()

    const onSync = vi.fn()
    const onAttach = vi.fn()
    const onDetach = vi.fn()

    const Host = defineComponent({
      setup() {
        const showSecond = ref(false)
        const targetRef = ref<HTMLElement | null>(null)
        const syncApi = useAppContentScrollSync(targetRef, { onSync, onAttach, onDetach })
        return { showSecond, targetRef, ...syncApi }
      },
      template: `
        <div>
          <main data-testid="app-content" class="scroller-a">
            <div v-if="!showSecond" ref="targetRef" data-testid="target-a" />
          </main>
          <main data-testid="app-content" class="scroller-b">
            <div v-if="showSecond" ref="targetRef" data-testid="target-b" />
          </main>
        </div>
      `
    })

    const wrapper = mount(Host, { attachTo: document.body })
    const scrollerA = wrapper.get('.scroller-a').element as HTMLElement
    const scrollerB = wrapper.get('.scroller-b').element as HTMLElement

    expect(wrapper.vm.getScroller()).toBe(scrollerA)

    onSync.mockClear()
    onAttach.mockClear()
    onDetach.mockClear()

    wrapper.vm.showSecond = true
    await nextTick()

    expect(onDetach).toHaveBeenCalledTimes(1)
    expect(onAttach).toHaveBeenCalledTimes(1)
    expect(onSync).toHaveBeenCalledWith(true)
    expect(wrapper.vm.getScroller()).toBe(scrollerB)

    // Old scroller no longer triggers sync; new scroller does
    onSync.mockClear()
    scrollerA.dispatchEvent(new Event('scroll'))
    flushFrame()
    expect(onSync).not.toHaveBeenCalled()

    scrollerB.dispatchEvent(new Event('scroll'))
    flushFrame()
    expect(onSync).toHaveBeenCalledTimes(1)
    expect(onSync).toHaveBeenCalledWith(false)

    wrapper.unmount()
  })

  it('is safe when window is undefined (SSR)', async () => {
    vi.stubGlobal('window', undefined)

    const onSync = vi.fn()
    let scrollerResult: HTMLElement | null = document.createElement('div')
    let cancelFn: (() => void) | null = null

    const Host = defineComponent({
      setup() {
        const targetRef = ref<HTMLElement | null>(null)
        const { getScroller, cancelScrollRaf } = useAppContentScrollSync(targetRef, { onSync })
        scrollerResult = getScroller()
        cancelFn = cancelScrollRaf
        return { targetRef }
      },
      template: '<main data-testid="app-content"><div ref="targetRef" /></main>'
    })

    const html = await renderToString(createSSRApp(Host))
    expect(html).toContain('data-testid="app-content"')
    expect(scrollerResult).toBeNull()
    expect(() => cancelFn?.()).not.toThrow()
    expect(onSync).not.toHaveBeenCalled()
  })

  it('coalesces burst ResizeObserver and resize events into a single rAF, upgrades pending scroll frames, and cancels cleanly on unmount', () => {
    vi.stubGlobal('ResizeObserver', MockResizeObserver)
    const { rafSpy, cafSpy, pending, flushFrame } = createManualRaf()

    const onSync = vi.fn()
    const Host = defineComponent({
      setup() {
        const targetRef = ref<HTMLElement | null>(null)
        useAppContentScrollSync(targetRef, { onSync })
        return { targetRef }
      },
      template: `
        <main data-testid="app-content">
          <div ref="targetRef" data-testid="target" />
        </main>
      `
    })

    const wrapper = mount(Host, { attachTo: document.body })
    const main = wrapper.get('[data-testid="app-content"]').element as HTMLElement

    // Initial attachBindings() measurement remains immediate
    expect(onSync).toHaveBeenCalledTimes(1)
    expect(onSync).toHaveBeenCalledWith(true)

    // Burst ResizeObserver + window resize callbacks coalesce into one rAF sync(true)
    onSync.mockClear()
    rafSpy.mockClear()
    for (let i = 0; i < 6; i++) {
      MockResizeObserver.instances[0]?.trigger()
      window.dispatchEvent(new Event('resize'))
    }
    expect(rafSpy).toHaveBeenCalledTimes(1)
    expect(pending.size).toBe(1)
    expect(onSync).not.toHaveBeenCalled()

    flushFrame()
    expect(onSync).toHaveBeenCalledTimes(1)
    expect(onSync).toHaveBeenCalledWith(true)

    // Scroll followed by ResizeObserver in the same frame upgrades pending sync(false) to sync(true)
    onSync.mockClear()
    rafSpy.mockClear()
    main.dispatchEvent(new Event('scroll'))
    MockResizeObserver.instances[0]?.trigger()
    main.dispatchEvent(new Event('scroll'))
    expect(rafSpy).toHaveBeenCalledTimes(1)
    expect(onSync).not.toHaveBeenCalled()

    flushFrame()
    expect(onSync).toHaveBeenCalledTimes(1)
    expect(onSync).toHaveBeenCalledWith(true)

    // Subsequent scroll-only frame resets pendingRefreshGeometry back to false
    onSync.mockClear()
    rafSpy.mockClear()
    main.dispatchEvent(new Event('scroll'))
    expect(rafSpy).toHaveBeenCalledTimes(1)
    flushFrame()
    expect(onSync).toHaveBeenCalledTimes(1)
    expect(onSync).toHaveBeenCalledWith(false)

    // Pending ResizeObserver/resize rAF cancels cleanly on unmount
    onSync.mockClear()
    cafSpy.mockClear()
    MockResizeObserver.instances[0]?.trigger()
    window.dispatchEvent(new Event('resize'))
    expect(pending.size).toBe(1)

    wrapper.unmount()
    expect(cafSpy).toHaveBeenCalledTimes(1)
    expect(pending.size).toBe(0)
    flushFrame()
    expect(onSync).not.toHaveBeenCalled()
  })
})
