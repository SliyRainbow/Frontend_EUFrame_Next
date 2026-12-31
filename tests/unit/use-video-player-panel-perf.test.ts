import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import VideoPlayerPanel from '../../app/components/content/detail/VideoPlayerPanel.vue'
import {
  DANMAKU_DISPLAY_SAVE_DEBOUNCE_MS,
  DANMAKU_PREFERENCES_STORAGE_KEY
} from '../../app/composables/content/useDanmakuPreferences'
import { useVideoResumeStore } from '../../app/composables/content/useVideoResumeStore'
import { resetNuxtImportMocks } from '../mocks/nuxt-imports'

interface MockDanmukuPluginHandle {
  emit: ReturnType<typeof vi.fn>
  load: ReturnType<typeof vi.fn>
  config: ReturnType<typeof vi.fn>
}

interface MockArtplayerHandle {
  currentTime: number
  duration?: number
  video: HTMLVideoElement
  emit: (event: string, ...args: unknown[]) => void
  switchUrl: ReturnType<typeof vi.fn>
}

const globalStubs = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

const basePlayer = {
  provider: 'artplayer' as const,
  sourceUrl: '/demo-ep1.mp4',
  posterUrl: '/poster.svg',
  duration: '05:00',
  danmakuCount: 3,
  subtitles: []
}

const sampleDanmaku = [
  { text: '正常弹幕', time: 5, color: '#FFFFFF', mode: 0 as const },
  { text: '剧透警告', time: 10, color: '#FFFFFF', mode: 0 as const },
  { text: '顶部弹幕', time: 15, color: '#FFFFFF', mode: 1 as const }
]

function getLastDanmukuPlugin(): MockDanmukuPluginHandle {
  return (globalThis as Record<string, unknown>).__lastDanmukuPlugin as MockDanmukuPluginHandle
}

function getLastArtplayer(): MockArtplayerHandle {
  return (globalThis as Record<string, unknown>).__lastMockArtplayer as MockArtplayerHandle
}

async function triggerSliderInput(input: HTMLInputElement, value: string) {
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await flushPromises()
}

describe('useVideoPlayerPanel performance optimizations', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-31T12:00:00Z'))
    window.localStorage.clear()
    resetNuxtImportMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    window.localStorage.clear()
    resetNuxtImportMocks()
  })

  it('updates plugin.config without reloading historical danmaku or writing localStorage on every display slider drag tick', async () => {
    const wrapper = mount(VideoPlayerPanel, {
      global: globalStubs,
      props: {
        player: basePlayer,
        danmaku: sampleDanmaku,
        resourceId: 'video-perf-1',
        episodeId: 'ep-1'
      }
    })
    await flushPromises()

    const plugin = getLastDanmukuPlugin()
    plugin.config.mockClear()
    plugin.load.mockClear()

    await wrapper.get('[data-testid="danmaku-settings-toggle"]').trigger('click')
    await flushPromises()

    const setItemSpy = vi.spyOn(window.localStorage, 'setItem')
    const opacityInput = wrapper.get<HTMLInputElement>('[data-testid="danmaku-opacity-slider"]').element
    const speedInput = wrapper.get<HTMLInputElement>('[data-testid="danmaku-speed-slider"]').element
    const fontSizeInput = wrapper.get<HTMLInputElement>('[data-testid="danmaku-fontsize-slider"]').element

    // Simulate rapid slider drag ticks (@input only, before pointer release)
    await triggerSliderInput(opacityInput, '0.85')
    await triggerSliderInput(opacityInput, '0.7')
    await triggerSliderInput(opacityInput, '0.55')
    await triggerSliderInput(speedInput, '7')
    await triggerSliderInput(fontSizeInput, '28')

    expect(plugin.config).toHaveBeenCalledTimes(5)
    expect(plugin.config).toHaveBeenLastCalledWith(expect.objectContaining({
      opacity: 0.55,
      speed: 7,
      fontSize: 28
    }))
    expect(plugin.load).not.toHaveBeenCalled()
    expect(setItemSpy).not.toHaveBeenCalled()

    // Releasing the slider (@change) flushes the batched write once immediately
    fontSizeInput.dispatchEvent(new Event('change', { bubbles: true }))
    await flushPromises()

    expect(setItemSpy).toHaveBeenCalledTimes(1)
    const saved = JSON.parse(window.localStorage.getItem(DANMAKU_PREFERENCES_STORAGE_KEY) || '{}')
    expect(saved.display).toMatchObject({ opacity: 0.55, speed: 7, fontSize: 28 })

    // Advancing past the debounce window does not trigger a duplicate write
    vi.advanceTimersByTime(DANMAKU_DISPLAY_SAVE_DEBOUNCE_MS * 2)
    expect(setItemSpy).toHaveBeenCalledTimes(1)

    // Shield rule changes still reload filtered historical danmaku and persist immediately
    await wrapper.get('[data-testid="danmaku-shield-mode-1"]').trigger('click')
    await flushPromises()

    expect(plugin.load).toHaveBeenCalledTimes(1)
    expect(plugin.load).toHaveBeenLastCalledWith([
      { text: '正常弹幕', time: 5, color: '#FFFFFF', mode: 0 },
      { text: '剧透警告', time: 10, color: '#FFFFFF', mode: 0 }
    ])
    expect(setItemSpy).toHaveBeenCalledTimes(2)

    wrapper.unmount()
  })

  it('flushes persistence and reloads historical danmaku once on resetDanmakuSettings', async () => {
    const wrapper = mount(VideoPlayerPanel, {
      global: globalStubs,
      props: {
        player: basePlayer,
        danmaku: sampleDanmaku,
        resourceId: 'video-perf-2',
        episodeId: 'ep-1'
      }
    })
    await flushPromises()

    const plugin = getLastDanmukuPlugin()
    await wrapper.get('[data-testid="danmaku-settings-toggle"]').trigger('click')
    await flushPromises()

    // Apply a shield rule and start a debounced slider drag
    await wrapper.get('[data-testid="danmaku-shield-mode-1"]').trigger('click')
    await flushPromises()

    const setItemSpy = vi.spyOn(window.localStorage, 'setItem')
    const opacityInput = wrapper.get<HTMLInputElement>('[data-testid="danmaku-opacity-slider"]').element
    await triggerSliderInput(opacityInput, '0.4')
    expect(setItemSpy).not.toHaveBeenCalled()

    plugin.load.mockClear()
    await wrapper.get('[data-testid="danmaku-settings-reset"]').trigger('click')
    await flushPromises()

    // Reset persists defaults immediately and reloads historical danmaku once
    expect(setItemSpy).toHaveBeenCalledTimes(1)
    expect(plugin.load).toHaveBeenCalledTimes(1)
    expect(plugin.load).toHaveBeenLastCalledWith(sampleDanmaku)

    // Pending slider debounce timer was cancelled and will not overwrite reset defaults
    vi.advanceTimersByTime(DANMAKU_DISPLAY_SAVE_DEBOUNCE_MS * 2)
    expect(setItemSpy).toHaveBeenCalledTimes(1)
    const saved = JSON.parse(window.localStorage.getItem(DANMAKU_PREFERENCES_STORAGE_KEY) || '{}')
    expect(saved.display?.opacity).toBe(1)
    expect(saved.shield?.allowTop).toBe(true)

    wrapper.unmount()
  })

  it('clears near-end resume entry only once per episode and resets guard on backward seek or episode switch', async () => {
    const store = useVideoResumeStore()
    store.save('video-perf-3', 'ep-1', 120, 300, Date.now())
    store.save('video-perf-3', 'ep-2', 90, 400, Date.now())

    const wrapper = mount(VideoPlayerPanel, {
      global: globalStubs,
      props: {
        player: { ...basePlayer, sourceUrl: '/demo-ep1.mp4' },
        resourceId: 'video-perf-3',
        episodeId: 'ep-1'
      }
    })
    await flushPromises()

    const art = getLastArtplayer()
    art.duration = 300

    const getItemSpy = vi.spyOn(window.localStorage, 'getItem')

    // Repeated timeupdate ticks inside the final 5% (>= 285s of 300s) clear only once
    for (let sec = 286; sec <= 295; sec += 1) {
      art.currentTime = sec
      art.emit('video:timeupdate')
    }

    expect(getItemSpy).toHaveBeenCalledTimes(1)
    expect(store.get('video-perf-3', 'ep-1')).toBeNull()

    // Seek backward to 50% (150s) -> saves a new resumable position and resets the guard
    art.currentTime = 150
    art.emit('video:timeupdate')
    expect(store.get('video-perf-3', 'ep-1')?.seconds).toBe(150)

    getItemSpy.mockClear()

    // Re-entering the final 5% clears again once, then skips subsequent ticks
    for (let sec = 288; sec <= 294; sec += 1) {
      art.currentTime = sec
      art.emit('video:timeupdate')
    }

    expect(getItemSpy).toHaveBeenCalledTimes(1)
    expect(store.get('video-perf-3', 'ep-1')).toBeNull()

    // Switching episodes resets the guard for ep-2
    await wrapper.setProps({
      player: { ...basePlayer, sourceUrl: '/demo-ep2.mp4' },
      episodeId: 'ep-2'
    })
    await flushPromises()

    art.duration = 400
    getItemSpy.mockClear()

    // Final 5% of 400s is >= 380s
    for (let sec = 382; sec <= 390; sec += 1) {
      art.currentTime = sec
      art.emit('video:timeupdate')
    }

    expect(getItemSpy).toHaveBeenCalledTimes(1)
    expect(store.get('video-perf-3', 'ep-2')).toBeNull()

    wrapper.unmount()
  })
})
