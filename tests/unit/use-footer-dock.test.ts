import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import { provideFooterDock, useFooterActionsTarget } from '../../app/composables/ui/useFooterDock'

interface MockMediaQueryList {
  matches: boolean
  media: string
  addEventListener: ReturnType<typeof vi.fn<(event: string, cb: () => void) => void>>
  removeEventListener: ReturnType<typeof vi.fn<(event: string, cb: () => void) => void>>
  trigger: (nextMatches: boolean) => void
  getListener: () => (() => void) | null
}

function createMockMediaQuery(initialMatches: boolean): MockMediaQueryList {
  let listener: (() => void) | null = null
  const media: MockMediaQueryList = {
    matches: initialMatches,
    media: '(max-width: 1023px)',
    addEventListener: vi.fn<(event: string, cb: () => void) => void>((event, cb) => {
      if (event === 'change') listener = cb
    }),
    removeEventListener: vi.fn<(event: string, cb: () => void) => void>((event, cb) => {
      if (event === 'change' && listener === cb) listener = null
    }),
    trigger(nextMatches: boolean) {
      media.matches = nextMatches
      listener?.()
    },
    getListener() {
      return listener
    }
  }
  return media
}

interface MockResizeObserverRecord {
  targets: Set<Element>
  disconnected: boolean
  trigger: () => void
}

function installResizeObserverMock() {
  const instances: MockResizeObserverRecord[] = []
  const original = globalThis.ResizeObserver

  class MockResizeObserver implements ResizeObserver {
    private readonly record: MockResizeObserverRecord

    constructor(callback: ResizeObserverCallback) {
      this.record = {
        targets: new Set<Element>(),
        disconnected: false,
        trigger: () => callback([], this)
      }
      instances.push(this.record)
    }

    observe(target: Element) {
      this.record.targets.add(target)
    }

    unobserve(target: Element) {
      this.record.targets.delete(target)
    }

    disconnect() {
      this.record.disconnected = true
      this.record.targets.clear()
    }
  }

  globalThis.ResizeObserver = MockResizeObserver

  return {
    instances,
    activeCount() {
      return instances.filter(instance => !instance.disconnected && instance.targets.size > 0).length
    },
    restore() {
      globalThis.ResizeObserver = original
    }
  }
}

interface MockMutationObserverRecord {
  targets: Set<Node>
  disconnected: boolean
  trigger: () => void
}

function installMutationObserverMock() {
  const instances: MockMutationObserverRecord[] = []
  const original = globalThis.MutationObserver

  class MockMutationObserver implements MutationObserver {
    private readonly record: MockMutationObserverRecord

    constructor(callback: MutationCallback) {
      this.record = {
        targets: new Set<Node>(),
        disconnected: false,
        trigger: () => callback([], this)
      }
      instances.push(this.record)
    }

    observe(target: Node) {
      this.record.targets.add(target)
    }

    disconnect() {
      this.record.disconnected = true
      this.record.targets.clear()
    }

    takeRecords(): MutationRecord[] {
      return []
    }
  }

  globalThis.MutationObserver = MockMutationObserver

  return {
    instances,
    activeCount() {
      return instances.filter(instance => !instance.disconnected && instance.targets.size > 0).length
    },
    triggerAll() {
      for (const instance of instances) {
        if (!instance.disconnected && instance.targets.size > 0) {
          instance.trigger()
        }
      }
    },
    restore() {
      globalThis.MutationObserver = original
    }
  }
}

function installRafMock() {
  let nextId = 1
  const pending = new Map<number, FrameRequestCallback>()
  const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
    const id = nextId++
    pending.set(id, cb)
    return id
  })
  const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id: number) => {
    pending.delete(id)
  })

  return {
    rafSpy,
    cancelSpy,
    pendingCount() {
      return pending.size
    },
    flush() {
      const entries = [...pending.entries()]
      pending.clear()
      for (const [, cb] of entries) cb(performance.now())
    }
  }
}

function configureScrollable(element: HTMLElement, options: { scrollTop: number, clientHeight: number, scrollHeight: number }) {
  let currentScrollTop = options.scrollTop
  const scrollTopReads = vi.fn<() => number>(() => currentScrollTop)
  Object.defineProperty(element, 'scrollTop', {
    configurable: true,
    get: scrollTopReads,
    set: (value: number) => {
      currentScrollTop = value
    }
  })
  Object.defineProperty(element, 'clientHeight', {
    configurable: true,
    value: options.clientHeight
  })
  Object.defineProperty(element, 'scrollHeight', {
    configurable: true,
    value: options.scrollHeight
  })
  return {
    scrollTopReads,
    setScrollTop(value: number) {
      currentScrollTop = value
    }
  }
}

function mountFooterDockHarness(options: { initialActions?: boolean } = {}) {
  const contentEl = document.createElement('main')
  const dockEl = document.createElement('div')
  const actionsEl = document.createElement('div')
  Object.defineProperty(dockEl, 'offsetHeight', { configurable: true, value: 64 })
  if (options.initialActions) {
    actionsEl.append(document.createElement('button'))
  }
  dockEl.append(actionsEl)
  document.body.append(contentEl, dockEl)

  const contentAddSpy = vi.spyOn(contentEl, 'addEventListener')
  const contentRemoveSpy = vi.spyOn(contentEl, 'removeEventListener')
  const windowAddSpy = vi.spyOn(window, 'addEventListener')
  const windowRemoveSpy = vi.spyOn(window, 'removeEventListener')

  let state!: ReturnType<typeof provideFooterDock>
  let injectedTarget!: ReturnType<typeof useFooterActionsTarget>

  const Child = defineComponent({
    setup() {
      injectedTarget = useFooterActionsTarget()
      return () => h('span')
    }
  })

  const Host = defineComponent({
    setup() {
      const contentRef = ref<HTMLElement | null>(contentEl)
      const dockRef = ref<HTMLElement | null>(dockEl)
      const actionsRef = ref<HTMLElement | null>(actionsEl)
      state = provideFooterDock(contentRef, dockRef, actionsRef)
      return () => h(Child)
    }
  })

  const wrapper = mount(Host, { attachTo: document.body })

  const countCalls = (
    spy: { mock: { calls: unknown[][] } },
    eventName: string
  ) => spy.mock.calls.filter(call => String(call[0]) === eventName).length

  return {
    wrapper,
    contentEl,
    dockEl,
    actionsEl,
    state,
    injectedTarget,
    scrollAdds: () => countCalls(contentAddSpy, 'scroll'),
    scrollRemoves: () => countCalls(contentRemoveSpy, 'scroll'),
    keydownAdds: () => countCalls(windowAddSpy, 'keydown'),
    keydownRemoves: () => countCalls(windowRemoveSpy, 'keydown'),
    cleanup() {
      wrapper.unmount()
      contentEl.remove()
      dockEl.remove()
    }
  }
}

describe('provideFooterDock', () => {
  let resizeMock: ReturnType<typeof installResizeObserverMock> | null = null
  let mutationMock: ReturnType<typeof installMutationObserverMock> | null = null

  beforeEach(() => {
    resetNuxtImportMocks()
    resizeMock = installResizeObserverMock()
    mutationMock = installMutationObserverMock()
  })

  afterEach(() => {
    resizeMock?.restore()
    resizeMock = null
    mutationMock?.restore()
    mutationMock = null
    vi.restoreAllMocks()
  })

  it('attaches zero scroll, keydown, ResizeObserver, or MutationObserver listeners on desktop viewports', () => {
    const media = createMockMediaQuery(false)
    vi.stubGlobal('matchMedia', vi.fn<(query: string) => MockMediaQueryList>(() => media))
    const raf = installRafMock()

    const harness = mountFooterDockHarness({ initialActions: true })
    const scrollMetrics = configureScrollable(harness.contentEl, {
      scrollTop: 120,
      clientHeight: 600,
      scrollHeight: 2000
    })

    try {
      expect(harness.state.mobile.value).toBe(false)
      expect(harness.injectedTarget.value).toBeNull()
      expect(harness.scrollAdds()).toBe(0)
      expect(harness.keydownAdds()).toBe(0)
      expect(resizeMock!.instances).toHaveLength(0)
      expect(mutationMock!.instances).toHaveLength(0)

      harness.contentEl.dispatchEvent(new Event('scroll'))
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }))
      harness.state.reveal()

      expect(raf.rafSpy).not.toHaveBeenCalled()
      expect(scrollMetrics.scrollTopReads).not.toHaveBeenCalled()
      expect(harness.state.hidden.value).toBe(false)
    } finally {
      harness.cleanup()
    }
  })

  it('observes actions mutations on actionless mobile pages without attaching scroll, keydown, or ResizeObserver', () => {
    const media = createMockMediaQuery(true)
    vi.stubGlobal('matchMedia', vi.fn<(query: string) => MockMediaQueryList>(() => media))
    const raf = installRafMock()

    const harness = mountFooterDockHarness({ initialActions: false })

    try {
      expect(harness.state.mobile.value).toBe(true)
      expect(harness.state.hasActions.value).toBe(false)
      expect(harness.injectedTarget.value).toBe(harness.actionsEl)
      expect(mutationMock!.activeCount()).toBe(1)
      expect(harness.scrollAdds()).toBe(0)
      expect(harness.keydownAdds()).toBe(0)
      expect(resizeMock!.activeCount()).toBe(0)

      harness.contentEl.dispatchEvent(new Event('scroll'))
      expect(raf.rafSpy).not.toHaveBeenCalled()
    } finally {
      harness.cleanup()
    }
  })

  it('attaches scroll, keydown, and ResizeObserver on mobile viewports with actions and toggles dock visibility', async () => {
    const media = createMockMediaQuery(true)
    vi.stubGlobal('matchMedia', vi.fn<(query: string) => MockMediaQueryList>(() => media))
    const raf = installRafMock()

    const harness = mountFooterDockHarness({ initialActions: true })
    const scrollMetrics = configureScrollable(harness.contentEl, {
      scrollTop: 100,
      clientHeight: 600,
      scrollHeight: 2000
    })

    try {
      expect(harness.state.mobile.value).toBe(true)
      expect(harness.state.hasActions.value).toBe(true)
      expect(harness.scrollAdds()).toBe(1)
      expect(harness.keydownAdds()).toBe(1)
      expect(resizeMock!.activeCount()).toBe(1)
      expect(mutationMock!.activeCount()).toBe(1)

      // Scroll down beyond threshold -> hides dock
      scrollMetrics.setScrollTop(160)
      harness.contentEl.dispatchEvent(new Event('scroll'))
      expect(raf.rafSpy).toHaveBeenCalledTimes(1)
      raf.flush()
      expect(harness.state.hidden.value).toBe(true)

      // Tab key reveals dock
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }))
      expect(harness.state.hidden.value).toBe(false)

      // Scroll down again -> hides dock
      scrollMetrics.setScrollTop(240)
      harness.contentEl.dispatchEvent(new Event('scroll'))
      raf.flush()
      expect(harness.state.hidden.value).toBe(true)

      // Route change reveals dock
      setMockRoute({ path: '/articles/2' })
      await nextTick()
      expect(harness.state.hidden.value).toBe(false)
    } finally {
      harness.cleanup()
    }
  })

  it('detaches all listeners and observers, cancels pending rAF, and resets hidden when transitioning from mobile to desktop', () => {
    const media = createMockMediaQuery(true)
    vi.stubGlobal('matchMedia', vi.fn<(query: string) => MockMediaQueryList>(() => media))
    const raf = installRafMock()

    const harness = mountFooterDockHarness({ initialActions: true })
    const scrollMetrics = configureScrollable(harness.contentEl, {
      scrollTop: 100,
      clientHeight: 600,
      scrollHeight: 2000
    })

    try {
      // Hide dock via scroll
      scrollMetrics.setScrollTop(180)
      harness.contentEl.dispatchEvent(new Event('scroll'))
      raf.flush()
      expect(harness.state.hidden.value).toBe(true)

      // Queue a pending rAF before transitioning to desktop
      scrollMetrics.setScrollTop(220)
      harness.contentEl.dispatchEvent(new Event('scroll'))
      expect(raf.pendingCount()).toBe(1)

      // Transition to desktop
      media.trigger(false)

      expect(harness.state.mobile.value).toBe(false)
      expect(harness.state.hidden.value).toBe(false)
      expect(harness.scrollRemoves()).toBe(1)
      expect(harness.keydownRemoves()).toBe(1)
      expect(resizeMock!.activeCount()).toBe(0)
      expect(mutationMock!.activeCount()).toBe(0)
      expect(raf.cancelSpy).toHaveBeenCalledTimes(1)
      expect(raf.pendingCount()).toBe(0)

      // Scrolling on desktop does not schedule any new frames
      const callsBefore = raf.rafSpy.mock.calls.length
      harness.contentEl.dispatchEvent(new Event('scroll'))
      expect(raf.rafSpy).toHaveBeenCalledTimes(callsBefore)
    } finally {
      harness.cleanup()
    }
  })

  it('detaches active listeners when actions are removed on mobile and re-attaches cleanly when actions return', () => {
    const media = createMockMediaQuery(true)
    vi.stubGlobal('matchMedia', vi.fn<(query: string) => MockMediaQueryList>(() => media))
    const raf = installRafMock()

    const harness = mountFooterDockHarness({ initialActions: false })
    const scrollMetrics = configureScrollable(harness.contentEl, {
      scrollTop: 100,
      clientHeight: 600,
      scrollHeight: 2000
    })

    try {
      expect(harness.scrollAdds()).toBe(0)
      expect(harness.keydownAdds()).toBe(0)
      expect(mutationMock!.activeCount()).toBe(1)

      // Dynamically add an action button -> attaches listeners
      harness.actionsEl.append(document.createElement('button'))
      mutationMock!.triggerAll()

      expect(harness.state.hasActions.value).toBe(true)
      expect(harness.scrollAdds()).toBe(1)
      expect(harness.keydownAdds()).toBe(1)
      expect(resizeMock!.activeCount()).toBe(1)

      // Scroll to hide, then queue another rAF
      scrollMetrics.setScrollTop(200)
      harness.contentEl.dispatchEvent(new Event('scroll'))
      raf.flush()
      expect(harness.state.hidden.value).toBe(true)

      scrollMetrics.setScrollTop(260)
      harness.contentEl.dispatchEvent(new Event('scroll'))
      expect(raf.pendingCount()).toBe(1)

      // Remove actions -> detaches active listeners, cancels pending rAF, resets hidden, keeps MutationObserver
      harness.actionsEl.replaceChildren()
      mutationMock!.triggerAll()

      expect(harness.state.hasActions.value).toBe(false)
      expect(harness.state.hidden.value).toBe(false)
      expect(harness.scrollRemoves()).toBe(1)
      expect(harness.keydownRemoves()).toBe(1)
      expect(resizeMock!.activeCount()).toBe(0)
      expect(mutationMock!.activeCount()).toBe(1)
      expect(raf.cancelSpy).toHaveBeenCalledTimes(1)
      expect(raf.pendingCount()).toBe(0)

      // Re-add actions -> listeners attach again and rAF works (frame was reset to 0)
      harness.actionsEl.append(document.createElement('button'))
      mutationMock!.triggerAll()

      expect(harness.state.hasActions.value).toBe(true)
      expect(harness.scrollAdds()).toBe(2)
      expect(harness.keydownAdds()).toBe(2)
      expect(resizeMock!.activeCount()).toBe(1)

      scrollMetrics.setScrollTop(340)
      harness.contentEl.dispatchEvent(new Event('scroll'))
      expect(raf.pendingCount()).toBe(1)
      raf.flush()
      expect(harness.state.hidden.value).toBe(true)
    } finally {
      harness.cleanup()
    }
  })

  it('cleans up all listeners, observers, and pending animation frames on unmount', () => {
    const media = createMockMediaQuery(true)
    vi.stubGlobal('matchMedia', vi.fn<(query: string) => MockMediaQueryList>(() => media))
    const raf = installRafMock()

    const harness = mountFooterDockHarness({ initialActions: true })
    const scrollMetrics = configureScrollable(harness.contentEl, {
      scrollTop: 100,
      clientHeight: 600,
      scrollHeight: 2000
    })

    scrollMetrics.setScrollTop(160)
    harness.contentEl.dispatchEvent(new Event('scroll'))
    expect(raf.pendingCount()).toBe(1)

    harness.cleanup()

    expect(media.getListener()).toBeNull()
    expect(harness.scrollRemoves()).toBe(1)
    expect(harness.keydownRemoves()).toBe(1)
    expect(resizeMock!.activeCount()).toBe(0)
    expect(mutationMock!.activeCount()).toBe(0)
    expect(raf.cancelSpy).toHaveBeenCalledTimes(1)
    expect(raf.pendingCount()).toBe(0)
  })

  it('stays SSR-safe when matchMedia, ResizeObserver, and MutationObserver are unavailable', () => {
    vi.stubGlobal('matchMedia', undefined)
    Reflect.set(globalThis, 'ResizeObserver', undefined)
    Reflect.set(globalThis, 'MutationObserver', undefined)

    const harness = mountFooterDockHarness({ initialActions: true })
    try {
      expect(harness.state.mobile.value).toBe(false)
      expect(harness.state.hidden.value).toBe(false)
      expect(harness.scrollAdds()).toBe(0)
      expect(harness.keydownAdds()).toBe(0)
    } finally {
      expect(() => harness.cleanup()).not.toThrow()
    }
  })
})
