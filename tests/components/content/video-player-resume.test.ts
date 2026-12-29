import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import VideoPlayerPanel from '../../../app/components/content/detail/VideoPlayerPanel.vue'
import {
  useVideoResumeStore,
  VIDEO_RESUME_SAVE_INTERVAL_MS
} from '../../../app/composables/content/useVideoResumeStore'
import { resetNuxtImportMocks, setMockRoute } from '../../mocks/nuxt-imports'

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
  danmakuCount: 0,
  subtitles: []
}

function getLastArtplayer(): MockArtplayerHandle {
  return (globalThis as Record<string, unknown>).__lastMockArtplayer as MockArtplayerHandle
}

describe('VideoPlayerPanel playback resume', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-29T10:00:00Z'))
    window.localStorage.clear()
    resetNuxtImportMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    window.localStorage.clear()
    resetNuxtImportMocks()
  })

  it('throttles saves during timeupdate and flushes immediately on pause, pagehide, and beforeunload', async () => {
    const store = useVideoResumeStore()
    const wrapper = mount(VideoPlayerPanel, {
      global: globalStubs,
      props: {
        player: basePlayer,
        resourceId: 'video-100',
        episodeId: 'ep-1'
      }
    })
    await flushPromises()

    const art = getLastArtplayer()
    art.duration = 300

    // Near-start (< 5s) should not be saved
    art.currentTime = 3
    art.emit('video:timeupdate')
    expect(store.get('video-100', 'ep-1')).toBeNull()

    // Valid position saves immediately on first eligible timeupdate
    art.currentTime = 20
    art.emit('video:timeupdate')
    expect(store.get('video-100', 'ep-1')?.seconds).toBe(20)

    // Subsequent timeupdate within throttle interval is ignored
    vi.advanceTimersByTime(VIDEO_RESUME_SAVE_INTERVAL_MS - 1000)
    art.currentTime = 24
    art.emit('video:timeupdate')
    expect(store.get('video-100', 'ep-1')?.seconds).toBe(20)

    // After throttle interval, timeupdate saves again
    vi.advanceTimersByTime(1000)
    art.currentTime = 26
    art.emit('video:timeupdate')
    expect(store.get('video-100', 'ep-1')?.seconds).toBe(26)

    // Pause flushes immediately even inside the throttle interval
    vi.advanceTimersByTime(500)
    art.currentTime = 33
    art.emit('video:pause')
    expect(store.get('video-100', 'ep-1')?.seconds).toBe(33)

    // pagehide flushes immediately
    vi.advanceTimersByTime(500)
    art.currentTime = 41
    window.dispatchEvent(new Event('pagehide'))
    expect(store.get('video-100', 'ep-1')?.seconds).toBe(41)

    // beforeunload flushes immediately
    vi.advanceTimersByTime(500)
    art.currentTime = 52
    window.dispatchEvent(new Event('beforeunload'))
    expect(store.get('video-100', 'ep-1')?.seconds).toBe(52)

    wrapper.unmount()
  })

  it('restores saved position on loadedmetadata, shows the resume banner, and supports restart & dismiss', async () => {
    const store = useVideoResumeStore()
    store.save('video-200', 'ep-1', 95, 300, Date.now())

    const wrapper = mount(VideoPlayerPanel, {
      global: globalStubs,
      props: {
        player: basePlayer,
        resourceId: 'video-200',
        episodeId: 'ep-1'
      }
    })
    await flushPromises()

    const art = getLastArtplayer()
    art.duration = 300
    art.emit('video:loadedmetadata')
    await flushPromises()

    expect(art.currentTime).toBe(95)
    expect(wrapper.emitted('time-change')).toContainEqual([95])
    expect(wrapper.find('[data-testid="video-resume-banner"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="video-resume-notice-text"]').text()).toContain('已为您定位至 01:35')
    expect(wrapper.get('[data-testid="video-resume-restart"]').text()).toBe('从头播放')

    // Click "从头播放" to reset to 0:00 and clear storage
    await wrapper.get('[data-testid="video-resume-restart"]').trigger('click')
    expect(art.currentTime).toBe(0)
    expect(wrapper.emitted('time-change')).toContainEqual([0])
    expect(store.get('video-200', 'ep-1')).toBeNull()
    expect(wrapper.find('[data-testid="video-resume-banner"]').exists()).toBe(false)

    wrapper.unmount()
  })

  it('auto-dismisses the resume banner after timeout and supports manual dismiss', async () => {
    const store = useVideoResumeStore()
    store.save('video-201', 'ep-1', 65, 300, Date.now())

    const wrapper = mount(VideoPlayerPanel, {
      global: globalStubs,
      props: {
        player: basePlayer,
        resourceId: 'video-201',
        episodeId: 'ep-1'
      }
    })
    await flushPromises()

    const art = getLastArtplayer()
    art.duration = 300
    art.emit('video:loadedmetadata')
    await flushPromises()

    expect(wrapper.find('[data-testid="video-resume-banner"]').exists()).toBe(true)
    vi.advanceTimersByTime(6_500)
    await flushPromises()
    expect(wrapper.find('[data-testid="video-resume-banner"]').exists()).toBe(false)

    wrapper.unmount()

    // Manual dismiss
    const wrapper2 = mount(VideoPlayerPanel, {
      global: globalStubs,
      props: {
        player: basePlayer,
        resourceId: 'video-201',
        episodeId: 'ep-1'
      }
    })
    await flushPromises()
    const art2 = getLastArtplayer()
    art2.duration = 300
    art2.emit('video:loadedmetadata')
    await flushPromises()

    expect(wrapper2.find('[data-testid="video-resume-banner"]').exists()).toBe(true)
    await wrapper2.get('[data-testid="video-resume-dismiss"]').trigger('click')
    expect(wrapper2.find('[data-testid="video-resume-banner"]').exists()).toBe(false)
    // Dismissing does not clear saved progress
    expect(store.get('video-201', 'ep-1')?.seconds).toBe(65)

    wrapper2.unmount()
  })

  it('skips restore for near-start and near-end saved timestamps', async () => {
    const store = useVideoResumeStore()

    // Near-start (< 5s)
    store.save('video-300', 'ep-start', 4, 300, Date.now())
    const nearStart = mount(VideoPlayerPanel, {
      global: globalStubs,
      props: { player: basePlayer, resourceId: 'video-300', episodeId: 'ep-start' }
    })
    await flushPromises()
    const artStart = getLastArtplayer()
    artStart.duration = 300
    artStart.emit('video:loadedmetadata')
    await flushPromises()
    expect(artStart.currentTime).toBe(0)
    expect(nearStart.find('[data-testid="video-resume-banner"]').exists()).toBe(false)
    nearStart.unmount()

    // Near-end (>= 95% of 600s -> 575s)
    store.save('video-300', 'ep-end', 575, 600, Date.now())
    const nearEnd = mount(VideoPlayerPanel, {
      global: globalStubs,
      props: { player: basePlayer, resourceId: 'video-300', episodeId: 'ep-end' }
    })
    await flushPromises()
    const artEnd = getLastArtplayer()
    artEnd.duration = 600
    artEnd.emit('video:loadedmetadata')
    await flushPromises()
    expect(artEnd.currentTime).toBe(0)
    expect(nearEnd.find('[data-testid="video-resume-banner"]').exists()).toBe(false)
    nearEnd.unmount()
  })

  it('clears the saved entry on video:ended while preserving ended emission for autoplay-next', async () => {
    const store = useVideoResumeStore()
    store.save('video-400', 'ep-1', 120, 300, Date.now())

    const wrapper = mount(VideoPlayerPanel, {
      global: globalStubs,
      props: { player: basePlayer, resourceId: 'video-400', episodeId: 'ep-1' }
    })
    await flushPromises()

    const art = getLastArtplayer()
    art.duration = 300
    art.emit('video:loadedmetadata')
    await flushPromises()
    expect(wrapper.find('[data-testid="video-resume-banner"]').exists()).toBe(true)

    art.emit('video:ended')
    await flushPromises()

    expect(store.get('video-400', 'ep-1')).toBeNull()
    expect(wrapper.find('[data-testid="video-resume-banner"]').exists()).toBe(false)
    expect(wrapper.emitted('ended')).toHaveLength(1)

    wrapper.unmount()
  })

  it('gives explicit URL timestamp query parameters precedence over saved resume position', async () => {
    const store = useVideoResumeStore()
    store.save('video-500', 'ep-1', 150, 300, Date.now())
    setMockRoute({ query: { t: '45' } })

    const wrapper = mount(VideoPlayerPanel, {
      global: globalStubs,
      props: { player: basePlayer, resourceId: 'video-500', episodeId: 'ep-1' }
    })
    await flushPromises()

    const art = getLastArtplayer()
    art.duration = 300
    art.emit('video:loadedmetadata')
    await flushPromises()

    expect(art.currentTime).toBe(45)
    expect(wrapper.find('[data-testid="video-resume-banner"]').exists()).toBe(false)
    wrapper.unmount()

    // Explicit ?t=0 should start from 0 and not restore saved progress
    setMockRoute({ query: { t: '0' } })
    const wrapperZero = mount(VideoPlayerPanel, {
      global: globalStubs,
      props: { player: basePlayer, resourceId: 'video-500', episodeId: 'ep-1' }
    })
    await flushPromises()
    const artZero = getLastArtplayer()
    artZero.duration = 300
    artZero.emit('video:loadedmetadata')
    await flushPromises()

    expect(artZero.currentTime).toBe(0)
    expect(wrapperZero.find('[data-testid="video-resume-banner"]').exists()).toBe(false)
    wrapperZero.unmount()
  })

  it('does not save or restore playback position in preview mode', async () => {
    const store = useVideoResumeStore()
    store.save('video-600', 'ep-1', 80, 300, Date.now())

    const wrapper = mount(VideoPlayerPanel, {
      global: globalStubs,
      props: {
        player: basePlayer,
        resourceId: 'video-600',
        episodeId: 'ep-1',
        preview: true
      }
    })
    await flushPromises()

    const art = getLastArtplayer()
    art.duration = 300
    art.emit('video:loadedmetadata')
    await flushPromises()

    expect(art.currentTime).toBe(0)
    expect(wrapper.find('[data-testid="video-resume-banner"]').exists()).toBe(false)

    art.currentTime = 110
    art.emit('video:timeupdate')
    art.emit('video:pause')
    expect(store.get('video-600', 'ep-1')?.seconds).toBe(80)

    wrapper.unmount()
  })

  it('flushes previous episode progress and restores next episode progress when switching episodes', async () => {
    const store = useVideoResumeStore()
    store.save('video-700', 'ep-2', 140, 400, Date.now())

    const wrapper = mount(VideoPlayerPanel, {
      global: globalStubs,
      props: {
        player: { ...basePlayer, sourceUrl: '/demo-ep1.mp4' },
        resourceId: 'video-700',
        episodeId: 'ep-1'
      }
    })
    await flushPromises()

    const art = getLastArtplayer()
    art.duration = 300
    art.currentTime = 75

    // Switch to episode 2
    await wrapper.setProps({
      player: { ...basePlayer, sourceUrl: '/demo-ep2.mp4' },
      episodeId: 'ep-2'
    })
    await flushPromises()

    // Old episode progress was flushed under ep-1
    expect(store.get('video-700', 'ep-1')?.seconds).toBe(75)

    // New episode metadata triggers restore for ep-2
    art.duration = 400
    art.currentTime = 0
    art.emit('video:loadedmetadata')
    await flushPromises()

    expect(art.currentTime).toBe(140)
    expect(wrapper.get('[data-testid="video-resume-notice-text"]').text()).toContain('已为您定位至 02:20')

    wrapper.unmount()
  })
})
