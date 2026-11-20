import { mount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { useCarouselAutoplay } from '../../app/composables/ui/useCarouselAutoplay'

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
