import Artplayer from 'artplayer'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createVideoSourceSwitcher, isVideoPlaybackCancellation, resumeVideoPlayback, videoPlaybackPlugin } from '../../app/runtime/videoPlayback.client'

// Exercise the unchanged dependency through its public plugin and playback methods.
vi.unmock('artplayer')
Artplayer.LOG_VERSION = false

const players: Artplayer[] = []
let sources: ReturnType<typeof createVideoSourceSwitcher>
const nativePlay = () => vi.mocked(HTMLMediaElement.prototype.play)

function createPlayer() {
  const container = document.createElement('div')
  document.body.append(container)
  const video = document.createElement('video')
  // Browsers dispatch loadstart after construction; happy-dom dispatches it inside the src setter.
  Object.defineProperty(video, 'src', { configurable: true, writable: true, value: '' })
  const art = new Artplayer({ container, url: '/first.mp4', muted: true, plugins: [videoPlaybackPlugin], proxy: () => {
    const initialVideo = container.querySelector('video')!
    video.append(...initialVideo.childNodes)
    return video
  } })
  players.push(art)
  return art
}

function deferredPlay() {
  let resolve!: () => void
  let reject!: (reason: Error) => void
  const promise = new Promise<void>((done, fail) => { resolve = done; reject = fail })
  return { promise, resolve, reject }
}

function request() {
  const controller = new AbortController()
  return { controller, current: vi.fn(() => true), signal: controller.signal }
}

function simulatePlaying(art: Artplayer) {
  let paused = false
  art.video.currentTime = 1
  Object.defineProperties(art.video, {
    readyState: { configurable: true, get: () => 4 },
    paused: { configurable: true, get: () => paused }
  })
  return vi.spyOn(art.video, 'pause').mockImplementation(() => { paused = true })
}

function rejectionEvent(reason: unknown) {
  const event = new Event('unhandledrejection', { cancelable: true })
  Object.defineProperty(event, 'reason', { value: reason })
  window.dispatchEvent(event)
  return event
}

beforeEach(() => {
  sources = createVideoSourceSwitcher()
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
})
afterEach(() => {
  sources.clear()
  for (const art of players.splice(0)) {
    if (!art.isDestroy) art.destroy()
    art.template.$container.remove()
  }
  vi.restoreAllMocks()
})

describe('video playback integration', () => {
  it('preserves the SDK initial metadata track used by subtitle loading', () => {
    const art = createPlayer()
    expect(art.video.querySelector('track')).toBe(art.template.$track)
    expect(art.video.textTracks[0]).toBeDefined()
  })

  it.each(['pause', 'load', 'destroy'])('retains rejection semantics for %s cancellations without reporting successful playback', async (operation) => {
    const art = createPlayer()
    const other = createPlayer()
    const otherPause = vi.spyOn(other.video, 'pause')
    const played = vi.fn()
    art.on('play', played)
    const pending = deferredPlay()
    nativePlay().mockReturnValueOnce(pending.promise)
    const cancellation = new DOMException('Playback interrupted', 'AbortError')
    const result = expect(art.play()).rejects.toBe(cancellation)

    if (operation === 'pause') art.pause()
    else if (operation === 'load') art.url = '/second.mp4'
    else art.destroy()
    pending.reject(cancellation)
    await result

    expect(isVideoPlaybackCancellation(cancellation)).toBe(true)
    expect(rejectionEvent(cancellation).defaultPrevented).toBe(true)
    expect(played).not.toHaveBeenCalled()
    expect(otherPause).not.toHaveBeenCalled()
    expect(art.template.$notice.textContent?.trim()).not.toBe(art.i18n.get('Play'))
  })

  it('does not filter cancellation errors from other requests', () => {
    createPlayer()
    const cancellation = new DOMException('Fetch interrupted', 'AbortError')
    expect(isVideoPlaybackCancellation(cancellation)).toBe(false)
    expect(rejectionEvent(cancellation).defaultPrevented).toBe(false)
  })

  it('preserves successful playback notifications and player mutex', async () => {
    const art = createPlayer()
    const other = createPlayer()
    const otherPause = vi.spyOn(other.video, 'pause')
    const played = vi.fn()
    art.on('play', played)

    await art.play()

    expect(played).toHaveBeenCalledOnce()
    expect(otherPause).toHaveBeenCalledOnce()
    expect(art.template.$notice.textContent?.trim()).toBe(art.i18n.get('Play'))
  })

  it.each(['NotAllowedError', 'NotSupportedError'])('preserves a genuine %s failure', async (name) => {
    const art = createPlayer()
    const failure = new DOMException('Playback failed', name)
    nativePlay().mockRejectedValueOnce(failure)
    await expect(art.play()).rejects.toBe(failure)
    expect(isVideoPlaybackCancellation(failure)).toBe(false)
    expect(rejectionEvent(failure).defaultPrevented).toBe(false)
  })

  it('settles a cancelled source resume and permits another source switch', async () => {
    const art = createPlayer()
    simulatePlaying(art)
    const pending = deferredPlay()
    nativePlay().mockReturnValueOnce(pending.promise)
    const changed = sources.switchSource(art, '/second.mp4', true, request())
    art.emit('video:canplay')
    await flushPromises()
    expect(nativePlay()).toHaveBeenCalledOnce()

    art.pause()
    pending.reject(new DOMException('Playback interrupted', 'AbortError'))
    await changed
    const next = sources.switchSource(art, '/third.mp4', false, request())
    art.emit('video:canplay')
    await next
    expect(art.url).toContain('/third.mp4')
    expect(art.video.paused).toBe(true)
  })

  it('rejects a genuine resume failure instead of leaving the source switch pending', async () => {
    const art = createPlayer()
    simulatePlaying(art)
    const failure = new DOMException('Playback is not allowed', 'NotAllowedError')
    nativePlay().mockRejectedValueOnce(failure)
    const result = expect(sources.switchSource(art, '/second.mp4', true, request())).rejects.toBe(failure)
    art.emit('video:canplay')
    await result
  })

  it('does not resume a superseded request and can resume its unchanged source for the next request', async () => {
    const art = createPlayer()
    simulatePlaying(art)
    const stale = request()
    const changed = sources.switchSource(art, '/second.mp4', true, stale)
    stale.current.mockReturnValue(false)
    art.emit('video:canplay')
    await changed
    expect(nativePlay()).not.toHaveBeenCalled()
    await resumeVideoPlayback(art, request())
    expect(nativePlay()).toHaveBeenCalledOnce()
  })

  it('cancels a pending resume when its request becomes invalid', async () => {
    const art = createPlayer()
    const pause = simulatePlaying(art)
    const pending = deferredPlay()
    nativePlay().mockReturnValueOnce(pending.promise)
    const current = request()
    const changed = sources.switchSource(art, '/second.mp4', true, current)
    art.emit('video:canplay')
    await flushPromises()
    pause.mockClear()
    current.controller.abort()
    expect(pause).toHaveBeenCalledOnce()
    pending.reject(new DOMException('Playback interrupted', 'AbortError'))
    await changed
  })

  it('releases an invalid source wait before media is ready and shares its load with a revalidated request', async () => {
    const art = createPlayer()
    const first = request()
    const abandoned = expect(sources.switchSource(art, '/second.mp4', false, first)).rejects.toMatchObject({ name: 'AbortError' })
    first.controller.abort()
    await abandoned

    const retry = sources.switchSource(art, '/second.mp4', false, request())
    art.emit('video:canplay')
    await retry
    expect(art.url).toContain('/second.mp4')
  })
})
