import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { describe, expect, it } from 'vitest'
import { createAudioPlayerController, useAudioPlayer, type AudioAdapter, type AudioPlayerController } from '../../app/composables/content/useAudioPlayer'

const grants = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('../../app/features/content/api/content-media-assets', () => ({ getMediaAssetAccess: grants.get }))

function deferredPlay() {
  let resolve!: () => void
  let reject!: (reason: Error) => void
  const promise = new Promise<void>((done, fail) => { resolve = done; reject = fail })
  return { promise, resolve, reject }
}

function playbackHarness() {
  const adapter: AudioAdapter = {
    src: '', currentTime: 0, duration: 180, volume: 1, muted: false, loop: false, paused: true,
    play: vi.fn(async () => {}), pause: vi.fn(), load: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn()
  }
  const tracks = ['a', 'b'].map(id => ({
    id, title: id, sourceUrl: `https://cdn.example.test/${id}.mp3`, duration: '03:00', fileName: `${id}.mp3`, mimeType: 'audio/mpeg'
  }))
  const controller = createAudioPlayerController(() => tracks, () => adapter)
  return { adapter, controller, tracks }
}

describe('useAudioPlayer', () => {
  it('renews an expired audio grant and preserves progress without sending cookies to the provider', async () => {
    const { adapter, controller, tracks } = playbackHarness()
    tracks[0]!.sourceUrl = '/api/v1/media/7/content'
    grants.get.mockResolvedValueOnce({ url: 'https://objects.example/first', method: 'GET', headers: {},
      credentials: 'omit', expiresAt: '2000-01-01T00:00:00Z' })
    await controller.playIndex(0)
    expect(adapter.src).toBe('https://objects.example/first')
    expect(adapter.crossOrigin).toBe('anonymous')
    adapter.currentTime = 121
    grants.get.mockResolvedValueOnce({ url: 'https://objects.example/renewed', method: 'GET', headers: {},
      credentials: 'omit', expiresAt: '2099-01-01T00:00:00Z' })
    const onError = vi.mocked(adapter.addEventListener).mock.calls.find(([name]) => name === 'error')![1]
    onError()
    await flushPromises()
    expect(adapter.src).toBe('https://objects.example/renewed')
    expect(adapter.currentTime).toBe(121)
    expect(controller.error.value).toBe('')
    controller.dispose()
  })

  it('discards a late grant after playback has been stopped', async () => {
    const { adapter, controller, tracks } = playbackHarness()
    tracks[0]!.sourceUrl = '/api/v1/media/7/content'
    let finish!: (value: object) => void
    grants.get.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    const playing = controller.playIndex(0)
    controller.pause()
    finish({ url: 'https://objects.example/stale', method: 'GET', headers: {}, credentials: 'omit' })
    await playing
    expect(adapter.play).not.toHaveBeenCalled()
    expect(adapter.src).toBe('')
    controller.dispose()
  })

  it('does not report a cancelled previous track as a failure of the next track', async () => {
    const { adapter, controller } = playbackHarness()
    const first = deferredPlay(), second = deferredPlay()
    vi.mocked(adapter.play).mockImplementationOnce(() => first.promise).mockImplementationOnce(() => second.promise)
    const pendingFirst = controller.playIndex(0)
    await flushPromises()
    const pendingSecond = controller.playIndex(1)
    await flushPromises()

    first.reject(new DOMException('The play() request was interrupted by a new load request.', 'AbortError'))
    await pendingFirst
    expect(controller.activeId.value).toBe('b')
    expect(controller.error.value).toBe('')
    expect(controller.loading.value).toBe(true)

    adapter.paused = false
    second.resolve()
    await pendingSecond
    expect(controller.playing.value).toBe(true)
    expect(controller.loading.value).toBe(false)
    controller.dispose()
  })

  it('ignores a stale successful play while a newer track is still loading', async () => {
    const { adapter, controller } = playbackHarness()
    const first = deferredPlay(), second = deferredPlay()
    vi.mocked(adapter.play).mockImplementationOnce(() => first.promise).mockImplementationOnce(() => second.promise)
    const pendingFirst = controller.playIndex(0)
    await flushPromises()
    const pendingSecond = controller.playIndex(1)
    await flushPromises()
    first.resolve()
    await pendingFirst
    expect(controller.loading.value).toBe(true)
    second.resolve()
    await pendingSecond
    expect(controller.loading.value).toBe(false)
    controller.dispose()
  })

  it('does not turn an intentionally paused pending request into a playback error', async () => {
    const { adapter, controller } = playbackHarness()
    const pending = deferredPlay()
    vi.mocked(adapter.play).mockImplementationOnce(() => pending.promise)
    const playing = controller.playIndex(0)
    await flushPromises()
    controller.pause()
    pending.reject(new DOMException('The play() request was interrupted by a call to pause().', 'AbortError'))
    await playing
    expect(controller.error.value).toBe('')
    expect(controller.loading.value).toBe(false)
    expect(controller.playing.value).toBe(false)
    controller.dispose()
  })

  it('clears a real playback error when the user retries the same track', async () => {
    const { adapter, controller } = playbackHarness()
    vi.mocked(adapter.play).mockRejectedValueOnce(new DOMException('Unsupported source', 'NotSupportedError'))
    await controller.playIndex(0)
    expect(controller.error.value).toBe('audio-error')

    vi.mocked(adapter.play).mockImplementationOnce(async () => { adapter.paused = false })
    await controller.toggle()
    expect(controller.error.value).toBe('')
    expect(controller.playing.value).toBe(true)
    expect(controller.loading.value).toBe(false)
    controller.dispose()
  })

  it('creates the controller without removed speed controls', () => {
    let controller: AudioPlayerController | null = null
    const Harness = defineComponent({
      setup() {
        controller = useAudioPlayer(() => [], () => null)
        return () => h('div')
      }
    })

    expect(() => mount(Harness)).not.toThrow()
    expect(controller).not.toBeNull()
    expect(controller).not.toHaveProperty('speed')
    expect(controller).not.toHaveProperty('setSpeed')
    expect(controller).toEqual(expect.objectContaining({
      toggle: expect.any(Function),
      seek: expect.any(Function),
      setVolume: expect.any(Function),
      toggleMute: expect.any(Function),
      cycleRepeat: expect.any(Function),
      previous: expect.any(Function),
      next: expect.any(Function),
      pause: expect.any(Function)
    }))
  })

  it('resumes playback without reloading audio src and resetting progress when toggling from paused state', async () => {
    let mockPaused = true
    const mockCurrentTime = 42
    const mockAdapter = {
      src: 'https://cdn.example.com/audio.mp3',
      currentTime: mockCurrentTime,
      duration: 180,
      volume: 1,
      muted: false,
      loop: false,
      get paused() { return mockPaused },
      set paused(val) { mockPaused = val },
      play: vi.fn(async () => { mockPaused = false }),
      pause: vi.fn(() => { mockPaused = true }),
      load: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    }
    const track = {
      id: 't1',
      title: 'Track 1',
      sourceUrl: 'https://cdn.example.com/audio.mp3',
      duration: '03:00',
      fileName: 'audio.mp3',
      mimeType: 'audio/mpeg'
    }
    let controller: AudioPlayerController | null = null
    const Harness = defineComponent({
      setup() {
        controller = useAudioPlayer(() => [track], () => mockAdapter as never)
        return () => h('div')
      }
    })
    mount(Harness)
    expect(controller).not.toBeNull()

    // Resume from paused
    await controller!.toggle()
    expect(mockAdapter.play).toHaveBeenCalled()
    // load should not have been triggered again because source matches
    expect(mockAdapter.load).not.toHaveBeenCalled()
  })
})
