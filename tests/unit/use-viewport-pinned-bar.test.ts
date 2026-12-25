import { defineComponent, ref } from 'vue'
import { mount } from '@vue/test-utils'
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
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.isPinned).toBe(false)

    // Reaches top threshold (top === 100)
    scrollTop = 140
    barTop = 100
    spacerTop = 100
    main.dispatchEvent(new Event('scroll'))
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
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.isPinned).toBe(false)

    wrapper.unmount()
  })
})
