import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { effectScope, ref, type EffectScope } from 'vue'
import { useFloatingPanel, type FloatingPanelOptions } from '../../app/composables/ui/useFloatingPanel'

/** 视口 1000 × 800；触发元素与面板的尺寸用桩给定，happy-dom 不做布局 */
function rect(left: number, top: number, width = 40, height = 40): DOMRect {
  return { left, top, right: left + width, bottom: top + height, width, height, x: left, y: top, toJSON: () => ({}) } as DOMRect
}

describe('useFloatingPanel', () => {
  let scope: EffectScope
  let anchor: HTMLElement
  let panelElement: HTMLElement

  beforeEach(() => {
    scope = effectScope()
    anchor = document.createElement('button')
    panelElement = document.createElement('div')
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1000)
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 })
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0)
      return 1
    })
  })

  afterEach(() => {
    scope.stop()
    vi.restoreAllMocks()
  })

  function panelSize(width: number, height: number) {
    Object.defineProperty(panelElement, 'offsetWidth', { configurable: true, value: width })
    Object.defineProperty(panelElement, 'scrollHeight', { configurable: true, value: height })
  }

  async function openAt(anchorRect: DOMRect, options: FloatingPanelOptions = {}) {
    vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue(anchorRect)
    const open = ref(false)
    const floating = scope.run(() => useFloatingPanel(() => anchor, ref(panelElement), () => open.value, options))!
    open.value = true
    await flushPromises()
    return { open, floating }
  }

  it('opens below the trigger using full available viewport height and suppresses redundant scrollbars when content fits', async () => {
    panelSize(256, 344)
    const { floating } = await openAt(rect(50, 100))

    expect(floating.placement.value).toBe('bottom')
    expect(floating.style.value).toEqual({
      position: 'fixed',
      left: '50px',
      top: '146px',
      maxHeight: '646px',
      overflowY: 'hidden'
    })
  })

  it('flips above when the space below cannot fit the content and space above is larger, and honors explicit maxHeight caps', async () => {
    panelSize(256, 344)
    const { floating } = await openAt(rect(50, 600))

    expect(floating.placement.value).toBe('top')
    expect(floating.style.value).toEqual({
      position: 'fixed',
      left: '50px',
      bottom: '206px',
      maxHeight: '586px',
      overflowY: 'hidden'
    })

    const capped = await openAt(rect(50, 600), { maxHeight: 320 })
    expect(capped.floating.placement.value).toBe('top')
    expect(capped.floating.style.value).toEqual({
      position: 'fixed',
      left: '50px',
      bottom: '206px',
      maxHeight: '320px'
    })
  })

  it('decides the side by the reserved height so growing results do not flip it later', async () => {
    panelSize(256, 60)
    const { floating } = await openAt(rect(50, 560), { reserveHeight: 300 })

    expect(floating.placement.value).toBe('top')
  })

  it('aligns to the right edge near the viewport edge and clamps a panel too wide for either side', async () => {
    panelSize(256, 100)
    const { floating } = await openAt(rect(900, 100))
    expect(floating.style.value.left).toBe('684px')

    panelSize(990, 100)
    floating.update()
    expect(floating.style.value.left).toBe('8px')
  })

  it('follows the trigger on scroll and listens only while open', async () => {
    const add = vi.spyOn(window, 'addEventListener')
    const remove = vi.spyOn(window, 'removeEventListener')
    panelSize(256, 100)
    const { open, floating } = await openAt(rect(50, 100))
    expect(add).toHaveBeenCalledWith('scroll', expect.any(Function), true)

    vi.mocked(anchor.getBoundingClientRect).mockReturnValue(rect(50, 40))
    window.dispatchEvent(new Event('scroll'))
    expect(floating.style.value.top).toBe('86px')

    open.value = false
    await flushPromises()
    expect(remove).toHaveBeenCalledWith('scroll', expect.any(Function), true)
  })

  it('does not start listening when it was closed again before it could be positioned', async () => {
    const add = vi.spyOn(window, 'addEventListener')
    panelSize(256, 100)
    vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue(rect(50, 100))
    const open = ref(false)
    scope.run(() => useFloatingPanel(() => anchor, ref(panelElement), () => open.value))

    open.value = true
    await Promise.resolve()
    open.value = false
    await flushPromises()

    expect(add).not.toHaveBeenCalledWith('scroll', expect.any(Function), true)
  })
})
