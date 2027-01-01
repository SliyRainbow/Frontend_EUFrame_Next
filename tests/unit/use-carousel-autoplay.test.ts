import { mount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { hasFocusLeftContainer, useCarouselAutoplay } from '../../app/composables/ui/useCarouselAutoplay'

function mountAutoplay() {
  const enabled = ref(true)
  const paused = ref(false)
  const onAdvance = vi.fn()
  let autoplay!: ReturnType<typeof useCarouselAutoplay>
  const wrapper = mount(defineComponent({
    setup() {
      autoplay = useCarouselAutoplay({ intervalMs: 1000, enabled: () => enabled.value, paused: () => paused.value, onAdvance })
      return () => h('div')
    }
  }))
  return { wrapper, enabled, paused, onAdvance, ...autoplay }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

it('keeps visual elapsed time and the remaining rotation delay aligned when paused and resumed', async () => {
  const autoplay = mountAutoplay()
  try {
    await vi.advanceTimersByTimeAsync(400)
    autoplay.paused.value = true
    expect(autoplay.progress.value).toMatchObject({ elapsedMs: 400, running: false })
    await vi.advanceTimersByTimeAsync(5000)
    expect(autoplay.onAdvance).not.toHaveBeenCalled()
    autoplay.paused.value = false
    expect(autoplay.progress.value).toMatchObject({ elapsedMs: 400, running: true })
    await vi.advanceTimersByTimeAsync(599)
    expect(autoplay.onAdvance).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(autoplay.onAdvance).toHaveBeenCalledTimes(1)
    expect(autoplay.progress.value).toMatchObject({ elapsedMs: 0, running: true })
  } finally { autoplay.wrapper.unmount() }
})

it('gives a manually selected work a full interval, including selection while paused', async () => {
  const autoplay = mountAutoplay()
  try {
    await vi.advanceTimersByTimeAsync(700)
    autoplay.paused.value = true
    autoplay.reset()
    expect(autoplay.progress.value).toMatchObject({ elapsedMs: 0, running: false })
    await vi.advanceTimersByTimeAsync(5000)
    autoplay.paused.value = false
    await vi.advanceTimersByTimeAsync(999)
    expect(autoplay.onAdvance).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(autoplay.onAdvance).toHaveBeenCalledTimes(1)
  } finally { autoplay.wrapper.unmount() }
})

it('preserves remaining time in a hidden tab and releases the visibility listener on unmount', async () => {
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const autoplay = mountAutoplay()
  await vi.advanceTimersByTimeAsync(600)
  hidden.mockReturnValue(true)
  document.dispatchEvent(new Event('visibilitychange'))
  expect(autoplay.progress.value).toMatchObject({ elapsedMs: 600, running: false })
  await vi.advanceTimersByTimeAsync(5000)
  hidden.mockReturnValue(false)
  document.dispatchEvent(new Event('visibilitychange'))
  await vi.advanceTimersByTimeAsync(400)
  expect(autoplay.onAdvance).toHaveBeenCalledTimes(1)
  autoplay.wrapper.unmount()
  expect(vi.getTimerCount()).toBe(0)
  document.dispatchEvent(new Event('visibilitychange'))
  expect(vi.getTimerCount()).toBe(0)
})

it('clears progress when automatic rotation is disabled and starts fresh when enabled again', async () => {
  const autoplay = mountAutoplay()
  try {
    await vi.advanceTimersByTimeAsync(600)
    autoplay.enabled.value = false
    expect(autoplay.progress.value).toMatchObject({ elapsedMs: 0, running: false })
    expect(vi.getTimerCount()).toBe(0)
    autoplay.enabled.value = true
    await vi.advanceTimersByTimeAsync(999)
    expect(autoplay.onAdvance).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(autoplay.onAdvance).toHaveBeenCalledTimes(1)
  } finally { autoplay.wrapper.unmount() }
})

it('pauses persistently via togglePause across transient unpause and visibility changes, and resumes from remaining time', async () => {
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const autoplay = mountAutoplay()
  try {
    expect(autoplay.userPaused.value).toBe(false)
    await vi.advanceTimersByTimeAsync(350)
    autoplay.togglePause()
    expect(autoplay.userPaused.value).toBe(true)
    expect(autoplay.progress.value).toMatchObject({ elapsedMs: 350, running: false })
    expect(vi.getTimerCount()).toBe(0)

    autoplay.paused.value = true
    autoplay.paused.value = false
    hidden.mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    hidden.mockReturnValue(false)
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(5000)
    expect(autoplay.onAdvance).not.toHaveBeenCalled()
    expect(autoplay.progress.value).toMatchObject({ elapsedMs: 350, running: false })
    expect(vi.getTimerCount()).toBe(0)

    autoplay.togglePause()
    expect(autoplay.userPaused.value).toBe(false)
    expect(autoplay.progress.value).toMatchObject({ elapsedMs: 350, running: true })
    await vi.advanceTimersByTimeAsync(649)
    expect(autoplay.onAdvance).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(autoplay.onAdvance).toHaveBeenCalledTimes(1)
  } finally { autoplay.wrapper.unmount() }
})

it('preserves userPaused across reset and stays inactive when disabled (e.g. reduced motion)', async () => {
  const autoplay = mountAutoplay()
  try {
    await vi.advanceTimersByTimeAsync(450)
    autoplay.togglePause()
    expect(autoplay.userPaused.value).toBe(true)
    autoplay.reset()
    expect(autoplay.userPaused.value).toBe(true)
    expect(autoplay.progress.value).toMatchObject({ elapsedMs: 0, running: false })
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(5000)
    expect(autoplay.onAdvance).not.toHaveBeenCalled()

    autoplay.togglePause()
    expect(autoplay.userPaused.value).toBe(false)
    await vi.advanceTimersByTimeAsync(999)
    expect(autoplay.onAdvance).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(autoplay.onAdvance).toHaveBeenCalledTimes(1)

    autoplay.enabled.value = false
    autoplay.togglePause()
    autoplay.togglePause()
    expect(autoplay.progress.value).toMatchObject({ elapsedMs: 0, running: false })
    expect(vi.getTimerCount()).toBe(0)
  } finally { autoplay.wrapper.unmount() }
})

function mockReducedMotionMedia(initialMatches: boolean) {
  let listener: (() => void) | null = null
  const media = {
    matches: initialMatches,
    addEventListener: vi.fn((event: string, cb: () => void) => {
      if (event === 'change') listener = cb
    }),
    removeEventListener: vi.fn((event: string, cb: () => void) => {
      if (event === 'change' && listener === cb) listener = null
    })
  }
  vi.stubGlobal('matchMedia', vi.fn(() => media))
  return {
    setMatches(next: boolean) {
      media.matches = next
      listener?.()
    }
  }
}

it('schedules no timers when prefers-reduced-motion: reduce matches even if enabled returns true', async () => {
  mockReducedMotionMedia(true)
  const autoplay = mountAutoplay()
  try {
    expect(autoplay.progress.value).toMatchObject({ elapsedMs: 0, running: false })
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(5000)
    expect(autoplay.onAdvance).not.toHaveBeenCalled()
    expect(autoplay.progress.value).toMatchObject({ elapsedMs: 0, running: false })
    expect(vi.getTimerCount()).toBe(0)
  } finally { autoplay.wrapper.unmount() }
})

it('stops active timers and resets elapsedMs if reduced motion turns on mid-session', async () => {
  const reducedMotion = mockReducedMotionMedia(false)
  const autoplay = mountAutoplay()
  try {
    expect(autoplay.progress.value).toMatchObject({ elapsedMs: 0, running: true })
    await vi.advanceTimersByTimeAsync(400)
    reducedMotion.setMatches(true)
    expect(autoplay.progress.value).toMatchObject({ elapsedMs: 0, running: false })
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(5000)
    expect(autoplay.onAdvance).not.toHaveBeenCalled()

    reducedMotion.setMatches(false)
    expect(autoplay.progress.value).toMatchObject({ elapsedMs: 0, running: true })
    await vi.advanceTimersByTimeAsync(999)
    expect(autoplay.onAdvance).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(autoplay.onAdvance).toHaveBeenCalledTimes(1)
  } finally { autoplay.wrapper.unmount() }
})

describe('hasFocusLeftContainer', () => {
  function createFocusEvent(currentTarget: EventTarget | null, relatedTarget: EventTarget | null) {
    const event = new FocusEvent('focusout', { relatedTarget })
    Object.defineProperty(event, 'currentTarget', { value: currentTarget })
    return event
  }

  it('returns false when focus moves to a descendant or stays on the container itself', () => {
    const container = document.createElement('section')
    const child = document.createElement('button')
    container.append(child)

    expect(hasFocusLeftContainer(createFocusEvent(container, child))).toBe(false)
    expect(hasFocusLeftContainer(createFocusEvent(container, container))).toBe(false)
  })

  it('returns true when focus moves outside the container, to null, or to a non-Node target', () => {
    const container = document.createElement('section')
    const outside = document.createElement('button')

    expect(hasFocusLeftContainer(createFocusEvent(container, outside))).toBe(true)
    expect(hasFocusLeftContainer(createFocusEvent(container, null))).toBe(true)
    expect(hasFocusLeftContainer(createFocusEvent(container, window))).toBe(true)
  })

  it('returns safely without throwing when currentTarget is not an HTMLElement', () => {
    const child = document.createElement('button')

    expect(hasFocusLeftContainer(createFocusEvent(null, child))).toBe(true)
    expect(hasFocusLeftContainer(createFocusEvent(window, child))).toBe(true)
    expect(hasFocusLeftContainer(createFocusEvent(document, child))).toBe(true)
  })
})
