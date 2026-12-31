import { scrollMainTo, suspendScrollAnchoring } from '../../app/utils/scrollNavigation'

describe('scroll anchoring during explicit content updates', () => {
  it('restores the original inline policy and priority without affecting a later owner', () => {
    const main = document.createElement('main')
    const controller = new AbortController()
    main.style.setProperty('overflow-anchor', 'auto', 'important')
    const restore = suspendScrollAnchoring(main, controller.signal)
    expect(main.style.getPropertyValue('overflow-anchor')).toBe('none')
    restore()
    expect(main.style.getPropertyValue('overflow-anchor')).toBe('auto')
    expect(main.style.getPropertyPriority('overflow-anchor')).toBe('important')
    main.style.setProperty('overflow-anchor', 'none')
    restore()
    controller.abort()
    expect(main.style.getPropertyValue('overflow-anchor')).toBe('none')
  })

  it('restores the inherited policy when the owning action is cancelled', () => {
    const main = document.createElement('main')
    const controller = new AbortController()
    const restore = suspendScrollAnchoring(main, controller.signal)
    expect(main.style.getPropertyValue('overflow-anchor')).toBe('none')
    controller.abort()
    expect(main.style.getPropertyValue('overflow-anchor')).toBe('')
    restore()
    expect(main.style.getPropertyValue('overflow-anchor')).toBe('')
  })

  it('does not change the policy for an already cancelled action', () => {
    const main = document.createElement('main')
    const controller = new AbortController()
    controller.abort()
    suspendScrollAnchoring(main, controller.signal)()
    expect(main.style.getPropertyValue('overflow-anchor')).toBe('')
  })
})

describe('interactive page scrolling', () => {
  let main: HTMLElement
  let controller: AbortController
  let frames: Map<number, FrameRequestCallback>
  let nextFrame: number

  function frame() {
    const pending = [...frames.values()]
    frames.clear()
    pending.forEach(callback => callback(window.performance.now()))
  }

  beforeEach(() => {
    main = document.createElement('main')
    document.body.append(main)
    main.scrollTop = 900
    Object.defineProperties(main, {
      scrollHeight: { configurable: true, value: 2000 },
      clientHeight: { configurable: true, value: 600 }
    })
    vi.spyOn(main, 'scrollTo').mockImplementation((options?: ScrollToOptions | number) => {
      if (typeof options === 'object' && options.behavior === 'instant') main.scrollTop = options.top ?? 0
    })
    controller = new AbortController()
    frames = new Map()
    nextFrame = 0
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.set(++nextFrame, callback)
      return nextFrame
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => { frames.delete(id) })
  })

  afterEach(() => {
    controller.abort()
    main.remove()
    vi.restoreAllMocks()
  })

  it('waits for native smooth scrolling to reach the target and releases its listeners', async () => {
    const completed = vi.fn()
    const scrolling = scrollMainTo(main, 120, { signal: controller.signal, reducedMotion: false }).then(completed)
    expect(main.scrollTo).toHaveBeenCalledWith({ top: 120, behavior: 'smooth' })
    main.scrollTop = 450
    frame()
    await Promise.resolve()
    expect(completed).not.toHaveBeenCalled()
    main.scrollTop = 120
    frame()
    await scrolling
    expect(completed).toHaveBeenCalledWith(true)
    expect(frames.size).toBe(0)
    main.dispatchEvent(new Event('wheel'))
    controller.abort()
    expect(main.scrollTo).toHaveBeenCalledTimes(1)
  })

  it('respects reduced motion and clamps the destination to the available scroll range', async () => {
    await expect(scrollMainTo(main, 3000, { signal: controller.signal, reducedMotion: true })).resolves.toBe(true)
    expect(main.scrollTo).toHaveBeenCalledWith({ top: 1400, behavior: 'instant' })
    expect(window.requestAnimationFrame).not.toHaveBeenCalled()
  })

  it.each(['wheel', 'touchstart', 'pointerdown'])('lets %s interrupt the movement without consuming the input', async (type) => {
    const scrolling = scrollMainTo(main, 0, { signal: controller.signal, reducedMotion: false })
    main.scrollTop = 520
    const input = new Event(type, { cancelable: true })
    main.dispatchEvent(input)
    await expect(scrolling).resolves.toBe(false)
    expect(main.scrollTo).toHaveBeenLastCalledWith({ top: 520, behavior: 'instant' })
    expect(input.defaultPrevented).toBe(false)
    expect(frames.size).toBe(0)
  })

  it.each(['PageDown', 'Escape', 'Tab'])('lets the %s key take control of navigation', async (key) => {
    const scrolling = scrollMainTo(main, 0, { signal: controller.signal, reducedMotion: false })
    document.dispatchEvent(new KeyboardEvent('keydown', { key }))
    await expect(scrolling).resolves.toBe(false)
    expect(frames.size).toBe(0)
  })

  it('stops when the owning view or action is invalidated', async () => {
    const scrolling = scrollMainTo(main, 0, { signal: controller.signal, reducedMotion: false })
    controller.abort()
    await expect(scrolling).resolves.toBe(false)
    expect(frames.size).toBe(0)
  })

  it('does not start a cancelled action or move an already aligned viewport', async () => {
    await expect(scrollMainTo(main, 900, { signal: controller.signal, reducedMotion: false })).resolves.toBe(true)
    controller.abort()
    await expect(scrollMainTo(main, 0, { signal: controller.signal, reducedMotion: false })).resolves.toBe(false)
    expect(main.scrollTo).not.toHaveBeenCalled()
  })

  it('releases the action if the browser cannot reach its original destination', async () => {
    const now = vi.spyOn(window.performance, 'now').mockReturnValue(0)
    const scrolling = scrollMainTo(main, 0, { signal: controller.signal, reducedMotion: false })
    now.mockReturnValue(2001)
    frame()
    await expect(scrolling).resolves.toBe(false)
    expect(frames.size).toBe(0)
  })
})
