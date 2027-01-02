import { mount } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { useStickySidebar } from '../../app/composables/ui/useStickySidebar'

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

describe('useStickySidebar', () => {
  function mountHarness(options: {
    viewportHeight: number
    sidebarHeight: number
    mainPadding?: number
    sticky?: boolean
  }) {
    const raf = createManualRaf()
    let scrollTop = 0
    const padding = options.mainPadding ?? 20
    const Host = defineComponent({
      setup() {
        const sidebarRef = ref<HTMLElement | null>(null)
        const state = useStickySidebar(sidebarRef, { topGap: 16, bottomGap: 16 })
        return { sidebarRef, ...state }
      },
      template: `
        <main data-testid="app-content" style="padding-top: ${padding}px; padding-bottom: ${padding}px;">
          <div data-testid="layout" style="display: grid;">
            <section data-testid="feed" />
            <aside
              ref="sidebarRef"
              data-testid="sidebar"
              :style="[{ position: '${options.sticky === false ? 'static' : 'sticky'}' }, stickySidebarStyle]"
            />
          </div>
        </main>
      `
    })

    const wrapper = mount(Host, { attachTo: document.body })
    const main = wrapper.get('[data-testid="app-content"]').element as HTMLElement
    const layout = wrapper.get('[data-testid="layout"]').element as HTMLElement
    const sidebar = wrapper.get('[data-testid="sidebar"]').element as HTMLElement

    Object.defineProperty(main, 'clientHeight', { configurable: true, get: () => options.viewportHeight })
    Object.defineProperty(main, 'scrollTop', { configurable: true, get: () => scrollTop })
    main.getBoundingClientRect = () => ({
      top: 72, left: 0, right: 1200, bottom: 72 + options.viewportHeight,
      width: 1200, height: options.viewportHeight, x: 0, y: 72, toJSON: () => ({})
    }) as DOMRect

    layout.getBoundingClientRect = () => ({
      top: 72 + padding + 8 - scrollTop, left: 0, right: 1136, bottom: 3000 - scrollTop,
      width: 1136, height: 3000, x: 0, y: 72 + padding + 8 - scrollTop, toJSON: () => ({})
    }) as DOMRect

    Object.defineProperty(sidebar, 'offsetHeight', { configurable: true, get: () => options.sidebarHeight })

    function dispatchScroll(next: number) {
      scrollTop = next
      main.dispatchEvent(new Event('scroll'))
    }

    function scrollTo(next: number) {
      dispatchScroll(next)
      raf.flushFrame()
    }

    return { wrapper, main, layout, sidebar, dispatchScroll, scrollTo, ...raf }
  }

  it('locks top offset at 0 relative to padded scrollport when the sidebar fits inside the viewport', () => {
    const { wrapper, scrollTo } = mountHarness({ viewportHeight: 900, sidebarHeight: 540, mainPadding: 20 })
    expect(wrapper.vm.stickyTopPx).toBe(0)

    scrollTo(400)
    expect(wrapper.vm.stickyTopPx).toBe(0)

    scrollTo(1200)
    expect(wrapper.vm.stickyTopPx).toBe(0)
    wrapper.unmount()
  })

  it('accounts for scroll container padding so tall sidebars reveal their bottom completely and glide back on upward scroll', () => {
    // viewportHeight = 800, mainPaddingTop = 20, mainPaddingBottom = 20, sidebarHeight = 1000
    // minTop = 800 - 20 - 20 - 1000 = -240, maxTop = 0
    const { wrapper, scrollTo } = mountHarness({ viewportHeight: 800, sidebarHeight: 1000, mainPadding: 20 })
    expect(wrapper.vm.stickyTopPx).toBe(0)

    // Scroll 20px down: naturalTop in sticky box drops from +8 to -12 -> top = -12
    scrollTo(20)
    expect(wrapper.vm.stickyTopPx).toBe(-12)

    // Scroll deep down to 600px -> clamps cleanly at minTop (-240px) so bottom boards sit 20px above viewport bottom
    scrollTo(600)
    expect(wrapper.vm.stickyTopPx).toBe(-240)

    // Scroll up 120px from 600 -> 480: immediately glides downward by +120px (-240 -> -120)
    scrollTo(480)
    expect(wrapper.vm.stickyTopPx).toBe(-120)

    // Continue scrolling up to 200: clamps at maxTop (0px, 20px below topbar via container padding)
    scrollTo(200)
    expect(wrapper.vm.stickyTopPx).toBe(0)

    wrapper.unmount()
  })

  it('remains neutral when responsive layout disables sticky positioning on narrow screens', () => {
    const { wrapper, scrollTo } = mountHarness({ viewportHeight: 800, sidebarHeight: 1100, sticky: false })
    scrollTo(500)
    expect(wrapper.vm.stickyTopPx).toBe(0)
    wrapper.unmount()
  })

  it('coalesces 120 rapid scroll events into one rAF per frame with zero steady-state getComputedStyle or getBoundingClientRect calls', () => {
    const { wrapper, main, layout, dispatchScroll, flushFrame, rafSpy } = mountHarness({
      viewportHeight: 800,
      sidebarHeight: 1000,
      mainPadding: 20
    })

    const rectSpy = vi.spyOn(Element.prototype, 'getBoundingClientRect')
    const mainRectOrig = main.getBoundingClientRect
    const layoutRectOrig = layout.getBoundingClientRect
    let customRectCalls = 0
    main.getBoundingClientRect = () => { customRectCalls++; return mainRectOrig() }
    layout.getBoundingClientRect = () => { customRectCalls++; return layoutRectOrig() }

    // Populate layout cache via resize
    window.dispatchEvent(new Event('resize'))
    flushFrame()

    const gcsSpy = vi.spyOn(window, 'getComputedStyle')
    rectSpy.mockClear()
    customRectCalls = 0
    rafSpy.mockClear()

    // 10 frames x 12 rapid scroll events = 120 scroll events
    for (let frame = 0; frame < 10; frame++) {
      for (let i = 0; i < 12; i++) {
        dispatchScroll((frame * 12 + i + 1) * 5)
      }
      flushFrame((frame + 1) * 16)
    }

    expect(rafSpy).toHaveBeenCalledTimes(10)
    expect(gcsSpy).toHaveBeenCalledTimes(0)
    expect(rectSpy).toHaveBeenCalledTimes(0)
    expect(customRectCalls).toBe(0)
    expect(wrapper.vm.stickyTopPx).toBe(-240)

    gcsSpy.mockRestore()
    rectSpy.mockRestore()
    wrapper.unmount()
  })

  it('short-circuits with zero getComputedStyle calls when sidebar is hidden (offsetHeight === 0) on narrow screens', () => {
    const { wrapper, dispatchScroll, flushFrame, rafSpy } = mountHarness({
      viewportHeight: 800,
      sidebarHeight: 0,
      mainPadding: 20
    })

    window.dispatchEvent(new Event('resize'))
    flushFrame()

    const gcsSpy = vi.spyOn(window, 'getComputedStyle')
    rafSpy.mockClear()

    for (let frame = 0; frame < 5; frame++) {
      for (let i = 0; i < 12; i++) {
        dispatchScroll((frame * 12 + i + 1) * 10)
      }
      flushFrame((frame + 1) * 16)
    }

    expect(rafSpy).toHaveBeenCalledTimes(5)
    expect(gcsSpy).toHaveBeenCalledTimes(0)
    expect(wrapper.vm.stickyTopPx).toBe(0)

    gcsSpy.mockRestore()
    wrapper.unmount()
  })

  it('cancels pending scroll rAF on unmount', () => {
    const { wrapper, dispatchScroll, cafSpy, pending } = mountHarness({
      viewportHeight: 800,
      sidebarHeight: 1000,
      mainPadding: 20
    })

    dispatchScroll(100)
    expect(pending.size).toBe(1)

    wrapper.unmount()
    expect(cafSpy).toHaveBeenCalled()
    expect(pending.size).toBe(0)
  })
})
