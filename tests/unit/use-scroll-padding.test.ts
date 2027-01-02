import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtAppMock } from '#imports'
import AppShell from '../../app/components/layout/AppShell.vue'
import MiniPlayerBar from '../../app/components/layout/MiniPlayerBar.vue'
import ReviewToolbar from '../../app/components/admin/review/ReviewToolbar.vue'
import { useScrollPaddingOffset } from '../../app/composables/ui/useScrollPadding'
import { fakeMusicRuntime, type FakeMusicRuntime } from '../fixtures/music-player'

const mockState = vi.hoisted(() => ({ runtime: null as FakeMusicRuntime | null }))
vi.mock('../../app/composables/music/useMusicPlayer', () => ({
  useMusicPlayer: () => mockState.runtime
}))

interface MockResizeObserverInstance {
  callback: ResizeObserverCallback
  targets: Set<Element>
  trigger: () => void
}

function installResizeObserverMock() {
  const instances: MockResizeObserverInstance[] = []
  const original = globalThis.ResizeObserver

  class MockResizeObserver implements ResizeObserver {
    private readonly record: MockResizeObserverInstance

    constructor(callback: ResizeObserverCallback) {
      this.record = {
        callback,
        targets: new Set<Element>(),
        trigger: () => {
          callback([], this)
        }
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
      this.record.targets.clear()
    }
  }

  globalThis.ResizeObserver = MockResizeObserver

  return {
    instances,
    triggerAll() {
      for (const instance of instances) {
        if (instance.targets.size > 0) {
          instance.trigger()
        }
      }
    },
    restore() {
      globalThis.ResizeObserver = original
    }
  }
}

function installMatchMediaMock(initialWidth: number) {
  let width = initialWidth
  const listeners = new Map<string, Set<() => void>>()
  const original = window.matchMedia

  function matchesQuery(query: string): boolean {
    const minMatch = query.match(/\(min-width:\s*(\d+)px\)/)
    if (minMatch) return width >= Number(minMatch[1])
    const maxMatch = query.match(/\(max-width:\s*(\d+)px\)/)
    if (maxMatch) return width <= Number(maxMatch[1])
    return false
  }

  window.matchMedia = vi.fn<(query: string) => MediaQueryList>().mockImplementation((query: string) => {
    const queryListeners = listeners.get(query) ?? new Set<() => void>()
    listeners.set(query, queryListeners)
    return {
      get matches() {
        return matchesQuery(query)
      },
      media: query,
      onchange: null,
      addListener: vi.fn<() => void>(),
      removeListener: vi.fn<() => void>(),
      addEventListener: (_event: string, cb: EventListenerOrEventListenerObject) => {
        if (typeof cb === 'function') queryListeners.add(cb as () => void)
      },
      removeEventListener: (_event: string, cb: EventListenerOrEventListenerObject) => {
        if (typeof cb === 'function') queryListeners.delete(cb as () => void)
      },
      dispatchEvent: vi.fn<() => boolean>(() => true)
    } as MediaQueryList
  })

  return {
    setWidth(nextWidth: number) {
      width = nextWidth
      for (const set of listeners.values()) {
        for (const cb of set) cb()
      }
    },
    restore() {
      window.matchMedia = original
    }
  }
}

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

async function waitForAnimationFrame() {
  await new Promise<void>(resolve => window.requestAnimationFrame(() => resolve()))
}

function setElementHeight(element: HTMLElement, height: number) {
  Object.defineProperty(element, 'offsetHeight', {
    configurable: true,
    value: height
  })
  element.getBoundingClientRect = () => ({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    bottom: height,
    right: 320,
    width: 320,
    height,
    toJSON: () => ({})
  })
}

const baseGlobal = {
  stubs: {
    ClientOnly: { template: '<slot />' },
    MascotCompanion: { template: '<div />' },
    ThemeEditorPanel: { template: '<div />' },
    Transition: false,
    NuxtLink: {
      props: ['to'],
      template: '<a :href="to"><slot /></a>'
    },
    UIcon: {
      props: ['name'],
      template: '<span :name="name" />'
    }
  }
}

describe('AppShell scroll-padding offset registry (WCAG 2.2 SC 2.4.11 / C43)', () => {
  let resizeMock: ReturnType<typeof installResizeObserverMock> | null = null
  let mediaMock: ReturnType<typeof installMatchMediaMock> | null = null

  beforeEach(() => {
    resetNuxtAppMock()
    mockState.runtime = fakeMusicRuntime(undefined, { artist: 'Test Artist' })
    mockState.runtime.meta.value = null
  })

  afterEach(() => {
    resizeMock?.restore()
    resizeMock = null
    mediaMock?.restore()
    mediaMock = null
    vi.restoreAllMocks()
  })

  it('keeps 0px scroll-padding offsets when no sticky bar or mini player is active', () => {
    resizeMock = installResizeObserverMock()
    mediaMock = installMatchMediaMock(1280)

    const wrapper = mount(AppShell, {
      attachTo: document.body,
      slots: {
        default: '<div data-testid="plain-page">Plain route</div>'
      },
      global: {
        ...baseGlobal,
        stubs: {
          ...baseGlobal.stubs,
          MiniPlayerBar: true
        }
      }
    })

    try {
      const shell = wrapper.get('[data-testid="app-shell"]')
      const style = shell.attributes('style') ?? ''
      expect(style).toContain('--scroll-padding-top-offset: 0px')
      expect(style).toContain('--scroll-padding-bottom-offset: 0px')
    } finally {
      wrapper.unmount()
    }
  })

  it('updates scroll-padding-top across sticky bar mount, resize, overlapping transitions, and unmount', async () => {
    resizeMock = installResizeObserverMock()
    mediaMock = installMatchMediaMock(1280)

    const StickyBar = defineComponent({
      props: {
        height: { type: Number, required: true },
        testId: { type: String, required: true }
      },
      setup(props) {
        const barRef = ref<HTMLElement | null>(null)
        useScrollPaddingOffset(barRef)
        return () => h('header', {
          'ref': (el) => {
            barRef.value = el as HTMLElement | null
            if (barRef.value) setElementHeight(barRef.value, props.height)
          },
          'data-testid': props.testId
        }, 'Sticky')
      }
    })

    const showPrimary = ref(true)
    const showSecondary = ref(false)
    const primaryHeight = ref(56)

    const Host = defineComponent({
      setup() {
        return () => h(AppShell, null, {
          default: () => [
            showPrimary.value ? h(StickyBar, { height: primaryHeight.value, testId: 'sticky-primary' }) : null,
            showSecondary.value ? h(StickyBar, { height: 84, testId: 'sticky-secondary' }) : null
          ]
        })
      }
    })

    const wrapper = mount(Host, {
      attachTo: document.body,
      global: {
        ...baseGlobal,
        stubs: {
          ...baseGlobal.stubs,
          MiniPlayerBar: true
        }
      }
    })

    try {
      await nextTick()
      const shell = wrapper.get('[data-testid="app-shell"]')
      expect(shell.attributes('style')).toContain('--scroll-padding-top-offset: calc(56px + 0.75rem)')

      // Simulate wrapped toolbar / 200% zoom increasing bar height
      const primaryEl = wrapper.get('[data-testid="sticky-primary"]').element as HTMLElement
      setElementHeight(primaryEl, 96)
      resizeMock.triggerAll()
      await waitForAnimationFrame()
      await nextTick()
      expect(shell.attributes('style')).toContain('--scroll-padding-top-offset: calc(96px + 0.75rem)')

      // Simulate overlapping transition with another sticky bar
      showSecondary.value = true
      await nextTick()
      expect(shell.attributes('style')).toContain('--scroll-padding-top-offset: calc(96px + 0.75rem)')

      // Unmount primary bar: falls back to secondary bar height
      showPrimary.value = false
      await nextTick()
      expect(shell.attributes('style')).toContain('--scroll-padding-top-offset: calc(84px + 0.75rem)')

      // Navigate to route with no sticky bar: resets to 0px
      showSecondary.value = false
      await nextTick()
      expect(shell.attributes('style')).toContain('--scroll-padding-top-offset: 0px')
    } finally {
      wrapper.unmount()
    }
  })

  it('respects mediaQuery-gated sticky toolbars across viewport resizes', async () => {
    resizeMock = installResizeObserverMock()
    mediaMock = installMatchMediaMock(1280)

    const MobileStickyToolbar = defineComponent({
      setup() {
        const barRef = ref<HTMLElement | null>(null)
        useScrollPaddingOffset(barRef, { mediaQuery: '(max-width: 639px)' })
        return () => h('div', {
          'ref': (el) => {
            barRef.value = el as HTMLElement | null
            if (barRef.value) setElementHeight(barRef.value, 48)
          },
          'data-testid': 'mobile-editor-toolbar'
        }, 'Toolbar')
      }
    })

    const wrapper = mount(AppShell, {
      attachTo: document.body,
      slots: {
        default: () => h(MobileStickyToolbar)
      },
      global: {
        ...baseGlobal,
        stubs: {
          ...baseGlobal.stubs,
          MiniPlayerBar: true
        }
      }
    })

    try {
      await nextTick()
      const shell = wrapper.get('[data-testid="app-shell"]')
      // Desktop: toolbar is not sticky
      expect(shell.attributes('style')).toContain('--scroll-padding-top-offset: 0px')

      // Resize to mobile (< 640px): toolbar becomes sticky
      mediaMock.setWidth(390)
      await nextTick()
      expect(shell.attributes('style')).toContain('--scroll-padding-top-offset: calc(48px + 0.75rem)')

      // Resize back to desktop: clears offset
      mediaMock.setWidth(1024)
      await nextTick()
      expect(shell.attributes('style')).toContain('--scroll-padding-top-offset: 0px')
    } finally {
      wrapper.unmount()
    }
  })

  it('registers MiniPlayerBar bottom clearance across visibility toggles, expansion, and desktop/mobile resizes', async () => {
    resizeMock = installResizeObserverMock()
    mediaMock = installMatchMediaMock(1280)

    const wrapper = mount(AppShell, {
      attachTo: document.body,
      slots: {
        default: '<div data-testid="page-slot">Feed</div>'
      },
      global: {
        ...baseGlobal,
        components: {
          MiniPlayerBar
        }
      }
    })

    try {
      await nextTick()
      const shell = wrapper.get('[data-testid="app-shell"]')
      expect(shell.attributes('style')).toContain('--scroll-padding-bottom-offset: 0px')

      // Start playback -> MiniPlayerBar becomes visible on desktop (bottom: 3.5rem + 0.75rem buffer = 4.25rem)
      const runtime = mockState.runtime!
      runtime.meta.value = fakeMusicRuntime(undefined, { artist: 'Artist' }).meta.value
      await vi.dynamicImportSettled()
      await flushPromises()
      const playerEl = wrapper.get('[data-testid="mini-player-bar"]').element as HTMLElement
      setElementHeight(playerEl, 52)
      resizeMock.triggerAll()
      await waitForAnimationFrame()
      await nextTick()
      expect(shell.attributes('style')).toContain('--scroll-padding-bottom-offset: calc(52px + 4.25rem)')

      // Expand MiniPlayerBar -> height grows
      await wrapper.get('[data-testid="mini-player-open"]').trigger('click')
      setElementHeight(playerEl, 64)
      resizeMock.triggerAll()
      await waitForAnimationFrame()
      await nextTick()
      expect(shell.attributes('style')).toContain('--scroll-padding-bottom-offset: calc(64px + 4.25rem)')

      // Resize to mobile (< 1024px) -> switches to mobile offset (combined with --footer-dock-height in CSS)
      mediaMock.setWidth(768)
      await nextTick()
      expect(shell.attributes('style')).toContain('--scroll-padding-bottom-offset: calc(64px + 0.75rem)')

      // Stop playback -> clears bottom offset immediately
      runtime.meta.value = null
      await nextTick()
      expect(shell.attributes('style')).toContain('--scroll-padding-bottom-offset: 0px')
    } finally {
      wrapper.unmount()
    }
  })

  it('integrates real ReviewToolbar sticky bar into AppShell scroll-padding-top and cleans up on unmount', async () => {
    resizeMock = installResizeObserverMock()
    mediaMock = installMatchMediaMock(1280)

    const showToolbar = ref(true)
    const Host = defineComponent({
      setup() {
        return () => h(AppShell, { mode: 'admin' }, {
          default: () => showToolbar.value
            ? h(ReviewToolbar, {
                title: 'Review Item',
                backLabel: 'Back',
                titleTestId: 'review-title',
                backTestId: 'review-back'
              })
            : null
        })
      }
    })

    const wrapper = mount(Host, {
      attachTo: document.body,
      global: baseGlobal
    })

    try {
      await nextTick()
      const toolbarEl = wrapper.get('[data-testid="review-toolbar"]').element as HTMLElement
      setElementHeight(toolbarEl, 58)
      resizeMock.triggerAll()
      await waitForAnimationFrame()
      await nextTick()

      const shell = wrapper.get('[data-testid="app-shell"]')
      expect(shell.attributes('style')).toContain('--scroll-padding-top-offset: calc(58px + 0.75rem)')

      showToolbar.value = false
      await nextTick()
      expect(shell.attributes('style')).toContain('--scroll-padding-top-offset: 0px')
    } finally {
      wrapper.unmount()
    }
  })

  it('stays SSR-safe when ResizeObserver is undefined', async () => {
    const originalResizeObserver = globalThis.ResizeObserver
    Reflect.set(globalThis, 'ResizeObserver', undefined)

    const StickyBar = defineComponent({
      setup() {
        const barRef = ref<HTMLElement | null>(null)
        useScrollPaddingOffset(barRef)
        return () => h('header', {
          'ref': (el) => {
            barRef.value = el as HTMLElement | null
            if (barRef.value) setElementHeight(barRef.value, 50)
          },
          'data-testid': 'ssr-safe-bar'
        }, 'Sticky')
      }
    })

    try {
      const wrapper = mount(AppShell, {
        attachTo: document.body,
        slots: {
          default: () => h(StickyBar)
        },
        global: {
          ...baseGlobal,
          stubs: {
            ...baseGlobal.stubs,
            MiniPlayerBar: true
          }
        }
      })

      try {
        await nextTick()
        expect(wrapper.get('[data-testid="app-shell"]').attributes('style'))
          .toContain('--scroll-padding-top-offset: calc(50px + 0.75rem)')
      } finally {
        wrapper.unmount()
      }
    } finally {
      globalThis.ResizeObserver = originalResizeObserver
    }
  })

  it('coalesces burst ResizeObserver notifications into one rAF measurement and cancels cleanly on unmount', async () => {
    resizeMock = installResizeObserverMock()
    mediaMock = installMatchMediaMock(1280)
    const { rafSpy, cafSpy, pending, flushFrame } = createManualRaf()

    let measuredHeight = 56
    const rectSpy = vi.fn(() => ({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      bottom: measuredHeight,
      right: 320,
      width: 320,
      height: measuredHeight,
      toJSON: () => ({})
    }))

    const StickyBar = defineComponent({
      setup() {
        const barRef = ref<HTMLElement | null>(null)
        useScrollPaddingOffset(barRef)
        return () => h('header', {
          'ref': (el) => {
            barRef.value = el as HTMLElement | null
            if (barRef.value) {
              Object.defineProperty(barRef.value, 'offsetHeight', {
                configurable: true,
                get: () => measuredHeight
              })
              barRef.value.getBoundingClientRect = rectSpy
            }
          },
          'data-testid': 'coalesced-bar'
        }, 'Sticky')
      }
    })

    const showBar = ref(true)
    const Host = defineComponent({
      setup() {
        return () => h(AppShell, null, {
          default: () => showBar.value ? h(StickyBar) : null
        })
      }
    })

    const wrapper = mount(Host, {
      attachTo: document.body,
      global: {
        ...baseGlobal,
        stubs: {
          ...baseGlobal.stubs,
          MiniPlayerBar: true
        }
      }
    })

    try {
      await nextTick()
      const shell = wrapper.get('[data-testid="app-shell"]')
      expect(shell.attributes('style')).toContain('--scroll-padding-top-offset: calc(56px + 0.75rem)')

      rectSpy.mockClear()
      rafSpy.mockClear()

      // Burst of ResizeObserver callbacks should coalesce into a single rAF measurement
      for (const nextHeight of [64, 72, 80, 96]) {
        measuredHeight = nextHeight
        resizeMock.triggerAll()
      }
      expect(rafSpy).toHaveBeenCalledTimes(1)
      expect(pending.size).toBe(1)
      expect(rectSpy).not.toHaveBeenCalled()
      expect(shell.attributes('style')).toContain('--scroll-padding-top-offset: calc(56px + 0.75rem)')

      flushFrame()
      await nextTick()
      expect(rectSpy).toHaveBeenCalledTimes(1)
      expect(shell.attributes('style')).toContain('--scroll-padding-top-offset: calc(96px + 0.75rem)')

      // Pending ResizeObserver rAF cancels cleanly when the bar unmounts
      rectSpy.mockClear()
      cafSpy.mockClear()
      measuredHeight = 112
      resizeMock.triggerAll()
      expect(pending.size).toBe(1)

      showBar.value = false
      await nextTick()
      expect(cafSpy).toHaveBeenCalledTimes(1)
      expect(pending.size).toBe(0)
      flushFrame()
      await nextTick()
      expect(rectSpy).not.toHaveBeenCalled()
      expect(shell.attributes('style')).toContain('--scroll-padding-top-offset: 0px')
    } finally {
      wrapper.unmount()
    }
  })
})
