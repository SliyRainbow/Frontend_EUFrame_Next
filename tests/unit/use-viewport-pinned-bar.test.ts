import { defineComponent, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { useViewportPinnedBar } from '../../app/composables/ui/useViewportPinnedBar'

function createRect(top: number, left: number, width: number, height: number): DOMRect {
  return {
    x: left,
    y: top,
    top,
    left,
    width,
    height,
    right: left + width,
    bottom: top + height,
    toJSON() {
      return { x: left, y: top, top, left, width, height, right: left + width, bottom: top + height }
    }
  } as DOMRect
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

describe('useViewportPinnedBar', () => {
  it('remains inert when scroll container has zero client dimensions in JSDOM', () => {
    const Harness = defineComponent({
      setup() {
        const barRef = ref<HTMLElement | null>(null)
        const spacerRef = ref<HTMLElement | null>(null)
        const state = useViewportPinnedBar(barRef, spacerRef, { pinAtRest: true })
        return { barRef, spacerRef, ...state }
      },
      template: `
        <main data-testid="app-content">
          <div ref="spacerRef" :style="spacerStyle" />
          <div ref="barRef" data-testid="bar" :style="pinnedStyle" />
        </main>
      `
    })

    const wrapper = mount(Harness, { attachTo: document.body })
    expect(wrapper.vm.isPinned).toBe(false)
    expect(wrapper.vm.pinnedStyle).toBeUndefined()
    wrapper.unmount()
  })

  it('pins to main viewport coordinates across scroll thresholds and suspends during page transitions', async () => {
    const { flushFrame } = createManualRaf()
    let scrollTop = 0
    let barTop = 240
    let spacerTop = 240

    const Harness = defineComponent({
      setup() {
        const barRef = ref<HTMLElement | null>(null)
        const spacerRef = ref<HTMLElement | null>(null)
        const state = useViewportPinnedBar(barRef, spacerRef, { fullBleed: true, pinAtRest: false })
        return { barRef, spacerRef, ...state }
      },
      template: `
        <main data-testid="app-content">
          <div v-show="isPinned" ref="spacerRef" data-testid="spacer" :style="spacerStyle" />
          <div ref="barRef" data-testid="bar" style="margin-top: 8px; margin-bottom: 16px;" :style="pinnedStyle" />
        </main>
      `
    })

    const wrapper = mount(Harness, { attachTo: document.body })
    const main = wrapper.get('[data-testid="app-content"]').element as HTMLElement
    const bar = wrapper.get('[data-testid="bar"]').element as HTMLElement
    const spacer = wrapper.get('[data-testid="spacer"]').element as HTMLElement

    Object.defineProperty(main, 'clientWidth', { configurable: true, get: () => 393 })
    Object.defineProperty(main, 'clientHeight', { configurable: true, get: () => 752 })
    Object.defineProperty(main, 'scrollTop', { configurable: true, get: () => scrollTop })
    Object.defineProperty(bar, 'offsetHeight', { configurable: true, get: () => 52 })

    main.getBoundingClientRect = () => createRect(100, 0, 393, 752)
    bar.getBoundingClientRect = () => createRect(barTop, 0, 393, 52)
    spacer.getBoundingClientRect = () => createRect(spacerTop, 0, 393, 52)

    // Still below hero threshold
    scrollTop = 60
    barTop = 180
    spacerTop = 180
    main.dispatchEvent(new Event('scroll'))
    flushFrame()
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.isPinned).toBe(false)

    // Reaches top threshold (top === 100)
    scrollTop = 140
    barTop = 100
    spacerTop = 100
    main.dispatchEvent(new Event('scroll'))
    flushFrame()
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.isPinned).toBe(true)
    expect(wrapper.vm.pinnedStyle).toEqual({
      position: 'fixed',
      top: '100px',
      left: '0px',
      width: '393px',
      marginTop: '0px',
      marginBottom: '0px',
      marginLeft: '0px',
      marginRight: '0px'
    })
    expect(wrapper.vm.spacerStyle).toEqual({
      height: '52px',
      marginTop: '8px',
      marginBottom: '16px'
    })

    // Suspends cleanly during GSAP page transition so ancestor transform never hijacks fixed positioning
    window.dispatchEvent(new CustomEvent('euframe:page-transition-start'))
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.isPinned).toBe(false)

    window.dispatchEvent(new CustomEvent('euframe:page-transition-end'))
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.isPinned).toBe(true)

    // Unpins when user scrolls back above the threshold
    scrollTop = 80
    barTop = 160
    spacerTop = 160
    main.dispatchEvent(new Event('scroll'))
    flushFrame()
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.isPinned).toBe(false)

    wrapper.unmount()
  })

  it('coalesces 120 rapid scroll events into one rAF per frame with zero steady-state getComputedStyle or layout reads', async () => {
    const { rafSpy, flushFrame } = createManualRaf()
    let scrollTop = 0
    let barTop = 300

    const Harness = defineComponent({
      setup() {
        const barRef = ref<HTMLElement | null>(null)
        const spacerRef = ref<HTMLElement | null>(null)
        const state = useViewportPinnedBar(barRef, spacerRef, { fullBleed: true, pinAtRest: false })
        return { barRef, spacerRef, ...state }
      },
      template: `
        <main data-testid="app-content">
          <div class="ancestor-a">
            <div class="ancestor-b">
              <div v-show="isPinned" ref="spacerRef" data-testid="spacer" :style="spacerStyle" />
              <div ref="barRef" data-testid="bar" style="margin-top: 8px; margin-bottom: 16px;" :style="pinnedStyle" />
            </div>
          </div>
        </main>
      `
    })

    const wrapper = mount(Harness, { attachTo: document.body })
    const main = wrapper.get('[data-testid="app-content"]').element as HTMLElement
    const bar = wrapper.get('[data-testid="bar"]').element as HTMLElement
    const spacer = wrapper.get('[data-testid="spacer"]').element as HTMLElement

    Object.defineProperty(main, 'clientWidth', { configurable: true, get: () => 1280 })
    Object.defineProperty(main, 'clientHeight', { configurable: true, get: () => 800 })
    Object.defineProperty(main, 'scrollTop', { configurable: true, get: () => scrollTop })
    Object.defineProperty(bar, 'offsetHeight', { configurable: true, get: () => 52 })

    const rectSpy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this === main) return createRect(72, 0, 1280, 800)
      if (this === bar || this === spacer) return createRect(barTop, 0, 1280, 52)
      return createRect(0, 0, 0, 0)
    })

    // Populate layout cache via resize
    window.dispatchEvent(new Event('resize'))
    flushFrame()
    await wrapper.vm.$nextTick()

    const gcsSpy = vi.spyOn(window, 'getComputedStyle')
    rectSpy.mockClear()
    rafSpy.mockClear()

    // 10 frames x 12 rapid scroll events = 120 scroll events in steady-state unpinned range (scrollTop 1..120, threshold 228)
    for (let frame = 0; frame < 10; frame++) {
      for (let i = 0; i < 12; i++) {
        scrollTop = frame * 12 + i + 1
        barTop = 300 - scrollTop
        main.dispatchEvent(new Event('scroll'))
      }
      flushFrame((frame + 1) * 16)
    }

    expect(rafSpy).toHaveBeenCalledTimes(10)
    expect(gcsSpy).toHaveBeenCalledTimes(0)
    expect(rectSpy).toHaveBeenCalledTimes(0)
    expect(wrapper.vm.isPinned).toBe(false)

    // Cross pin threshold once (scrollTop = 240, barTop = 60 <= 72)
    scrollTop = 240
    barTop = 60
    main.dispatchEvent(new Event('scroll'))
    flushFrame(176)
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.isPinned).toBe(true)

    // Steady-state pinned scrolling (another 120 scroll events across 10 frames)
    gcsSpy.mockClear()
    rectSpy.mockClear()
    rafSpy.mockClear()

    for (let frame = 0; frame < 10; frame++) {
      for (let i = 0; i < 12; i++) {
        scrollTop = 250 + frame * 12 + i
        barTop = 300 - scrollTop
        main.dispatchEvent(new Event('scroll'))
      }
      flushFrame((frame + 12) * 16)
    }

    expect(rafSpy).toHaveBeenCalledTimes(10)
    expect(gcsSpy).toHaveBeenCalledTimes(0)
    expect(rectSpy).toHaveBeenCalledTimes(0)
    expect(wrapper.vm.isPinned).toBe(true)

    gcsSpy.mockRestore()
    rectSpy.mockRestore()
    wrapper.unmount()
  })

  it('suspends immediately on global transition dataset flags and cancels pending rAF on unmount', async () => {
    const { cafSpy, pending, flushFrame } = createManualRaf()
    let scrollTop = 140
    let barTop = 100

    const Harness = defineComponent({
      setup() {
        const barRef = ref<HTMLElement | null>(null)
        const spacerRef = ref<HTMLElement | null>(null)
        const state = useViewportPinnedBar(barRef, spacerRef, { fullBleed: true, pinAtRest: false })
        return { barRef, spacerRef, ...state }
      },
      template: `
        <main data-testid="app-content">
          <div v-show="isPinned" ref="spacerRef" data-testid="spacer" :style="spacerStyle" />
          <div ref="barRef" data-testid="bar" :style="pinnedStyle" />
        </main>
      `
    })

    const wrapper = mount(Harness, { attachTo: document.body })
    const main = wrapper.get('[data-testid="app-content"]').element as HTMLElement
    const bar = wrapper.get('[data-testid="bar"]').element as HTMLElement
    const spacer = wrapper.get('[data-testid="spacer"]').element as HTMLElement

    Object.defineProperty(main, 'clientWidth', { configurable: true, get: () => 393 })
    Object.defineProperty(main, 'clientHeight', { configurable: true, get: () => 752 })
    Object.defineProperty(main, 'scrollTop', { configurable: true, get: () => scrollTop })
    Object.defineProperty(bar, 'offsetHeight', { configurable: true, get: () => 52 })
    main.getBoundingClientRect = () => createRect(100, 0, 393, 752)
    bar.getBoundingClientRect = () => createRect(barTop, 0, 393, 52)
    spacer.getBoundingClientRect = () => createRect(barTop, 0, 393, 52)

    window.dispatchEvent(new Event('resize'))
    flushFrame()
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.isPinned).toBe(true)

    // Synchronous dataset flag suspends pinning on the very next scroll frame without resize
    document.documentElement.dataset.sidebarTransitioning = 'true'
    scrollTop = 160
    barTop = 80
    main.dispatchEvent(new Event('scroll'))
    flushFrame()
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.isPinned).toBe(false)
    delete document.documentElement.dataset.sidebarTransitioning

    // Schedule a scroll rAF and unmount before it fires
    main.dispatchEvent(new Event('scroll'))
    expect(pending.size).toBe(1)
    wrapper.unmount()
    expect(cafSpy).toHaveBeenCalled()
    expect(pending.size).toBe(0)
  })
})
