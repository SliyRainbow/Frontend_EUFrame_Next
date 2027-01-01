import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref, type EffectScope } from 'vue'
import { useOutsidePointerDown } from '../../app/composables/ui/useOutsidePointerDown'

describe('useOutsidePointerDown', () => {
  let scope: EffectScope
  let root: HTMLDivElement
  let child: HTMLButtonElement
  let teleported: HTMLDivElement
  let outside: HTMLDivElement

  beforeEach(() => {
    scope = effectScope()
    root = document.createElement('div')
    child = document.createElement('button')
    root.appendChild(child)
    teleported = document.createElement('div')
    outside = document.createElement('div')
    document.body.append(root, teleported, outside)
  })

  afterEach(() => {
    scope.stop()
    root.remove()
    teleported.remove()
    outside.remove()
    vi.restoreAllMocks()
  })

  it('ignores pointerdown inside the target container and its descendants', () => {
    const onOutside = vi.fn<(event: PointerEvent) => void>()
    const rootRef = ref<HTMLElement | null>(root)

    scope.run(() => {
      useOutsidePointerDown(rootRef, onOutside)
    })

    root.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    child.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))

    expect(onOutside).not.toHaveBeenCalled()
  })

  it('invokes the callback on outside pointerdown with the event', () => {
    const onOutside = vi.fn<(event: PointerEvent) => void>()
    const rootRef = ref<HTMLElement | null>(root)

    scope.run(() => {
      useOutsidePointerDown(rootRef, onOutside)
    })

    const event = new PointerEvent('pointerdown', { bubbles: true })
    outside.dispatchEvent(event)

    expect(onOutside).toHaveBeenCalledTimes(1)
    expect(onOutside).toHaveBeenCalledWith(event)
  })

  it('supports multiple target containers such as a trigger root and a teleported panel', () => {
    const onOutside = vi.fn<(event: PointerEvent) => void>()
    const rootRef = ref<HTMLElement | null>(root)
    const panelRef = ref<HTMLElement | null>(teleported)

    scope.run(() => {
      useOutsidePointerDown([rootRef, panelRef], onOutside)
    })

    child.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    teleported.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(onOutside).not.toHaveBeenCalled()

    outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(onOutside).toHaveBeenCalledTimes(1)
  })

  it('attaches and removes the document listener according to the enabled state', async () => {
    const addSpy = vi.spyOn(document, 'addEventListener')
    const removeSpy = vi.spyOn(document, 'removeEventListener')
    const onOutside = vi.fn<(event: PointerEvent) => void>()
    const rootRef = ref<HTMLElement | null>(root)
    const enabled = ref(false)

    scope.run(() => {
      useOutsidePointerDown(rootRef, onOutside, enabled)
    })

    expect(addSpy.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(0)

    outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(onOutside).not.toHaveBeenCalled()

    enabled.value = true
    await nextTick()
    expect(addSpy.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(1)

    outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(onOutside).toHaveBeenCalledTimes(1)

    enabled.value = false
    await nextTick()
    expect(removeSpy.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(1)

    outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(onOutside).toHaveBeenCalledTimes(1)
  })

  it('supports getter functions for targets and enabled state', async () => {
    const onOutside = vi.fn<(event: PointerEvent) => void>()
    const open = ref(false)

    scope.run(() => {
      useOutsidePointerDown(() => root, onOutside, () => open.value)
    })

    outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(onOutside).not.toHaveBeenCalled()

    open.value = true
    await nextTick()

    child.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(onOutside).not.toHaveBeenCalled()

    outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(onOutside).toHaveBeenCalledTimes(1)
  })

  it('removes the document listener when the reactive scope is disposed', () => {
    const removeSpy = vi.spyOn(document, 'removeEventListener')
    const onOutside = vi.fn<(event: PointerEvent) => void>()
    const rootRef = ref<HTMLElement | null>(root)

    scope.run(() => {
      useOutsidePointerDown(rootRef, onOutside)
    })

    scope.stop()

    expect(removeSpy.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(1)
    outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(onOutside).not.toHaveBeenCalled()
  })

  it('handles null targets safely by treating pointerdown as outside', () => {
    const onOutside = vi.fn<(event: PointerEvent) => void>()
    const missingRef = ref<HTMLElement | null>(null)

    scope.run(() => {
      useOutsidePointerDown([missingRef], onOutside)
    })

    outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(onOutside).toHaveBeenCalledTimes(1)
  })

  it('defaults to bubble phase when options are omitted', () => {
    const addSpy = vi.spyOn(document, 'addEventListener')
    const removeSpy = vi.spyOn(document, 'removeEventListener')
    const onOutside = vi.fn<(event: PointerEvent) => void>()
    const rootRef = ref<HTMLElement | null>(root)

    outside.addEventListener('pointerdown', event => event.stopPropagation())

    scope.run(() => {
      useOutsidePointerDown(rootRef, onOutside)
    })

    const addCall = addSpy.mock.calls.find(([type]) => type === 'pointerdown')
    expect(addCall?.[2]).toBe(false)

    outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(onOutside).not.toHaveBeenCalled()

    scope.stop()
    const removeCall = removeSpy.mock.calls.find(([type]) => type === 'pointerdown')
    expect(removeCall?.[2]).toBe(false)
  })

  it('registers and removes a capture-phase listener when capture is true', async () => {
    const addSpy = vi.spyOn(document, 'addEventListener')
    const removeSpy = vi.spyOn(document, 'removeEventListener')
    const onOutside = vi.fn<(event: PointerEvent) => void>()
    const rootRef = ref<HTMLElement | null>(root)
    const enabled = ref(false)

    outside.addEventListener('pointerdown', event => event.stopPropagation())

    scope.run(() => {
      useOutsidePointerDown(rootRef, onOutside, enabled, { capture: true })
    })

    expect(addSpy.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(0)

    enabled.value = true
    await nextTick()
    const addCalls = addSpy.mock.calls.filter(([type]) => type === 'pointerdown')
    expect(addCalls).toHaveLength(1)
    expect(addCalls[0]?.[2]).toBe(true)

    // Inside target is still ignored in capture phase
    child.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(onOutside).not.toHaveBeenCalled()

    // Outside target triggers callback even when bubble propagation is stopped
    const event = new PointerEvent('pointerdown', { bubbles: true })
    outside.dispatchEvent(event)
    expect(onOutside).toHaveBeenCalledTimes(1)
    expect(onOutside).toHaveBeenCalledWith(event)

    enabled.value = false
    await nextTick()
    const removeCalls = removeSpy.mock.calls.filter(([type]) => type === 'pointerdown')
    expect(removeCalls).toHaveLength(1)
    expect(removeCalls[0]?.[2]).toBe(true)

    outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(onOutside).toHaveBeenCalledTimes(1)
  })

  it('removes the capture-phase listener when the reactive scope is disposed', () => {
    const removeSpy = vi.spyOn(document, 'removeEventListener')
    const onOutside = vi.fn<(event: PointerEvent) => void>()
    const rootRef = ref<HTMLElement | null>(root)

    scope.run(() => {
      useOutsidePointerDown(rootRef, onOutside, true, { capture: true })
    })

    scope.stop()

    const removeCalls = removeSpy.mock.calls.filter(([type]) => type === 'pointerdown')
    expect(removeCalls).toHaveLength(1)
    expect(removeCalls[0]?.[2]).toBe(true)

    outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(onOutside).not.toHaveBeenCalled()
  })
})
