import type { ArtplayerPlayback } from '../composables/content/videoPlayerTypes'

interface PlaybackCancellations {
  reasons: WeakSet<object>
  handle: (event: PromiseRejectionEvent) => void
}

const hotData = import.meta.hot?.data
const retainedRegistries: unknown = hotData?.videoPlaybackRegistries
// This module owns the HMR entry; its window registries retain cancellation ownership across reloads.
const registries: WeakMap<Window, PlaybackCancellations> = retainedRegistries instanceof WeakMap
  ? retainedRegistries as WeakMap<Window, PlaybackCancellations>
  : new WeakMap()
if (hotData) hotData.videoPlaybackRegistries = registries

function isAbortReason(reason: unknown): reason is object & { name: 'AbortError' } {
  return reason !== null && typeof reason === 'object' && 'name' in reason && reason.name === 'AbortError'
}

/** Keeps cancellation ownership until the browser window closes, including rejections after player removal. */
function windowCancellations(): PlaybackCancellations {
  const existing = registries.get(window)
  const state: PlaybackCancellations = existing ?? { reasons: new WeakSet<object>(), handle: () => {} }
  state.handle = (event) => {
    if (!isAbortReason(event.reason) || !state.reasons.has(event.reason)) return
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  if (!existing) {
    window.addEventListener('unhandledrejection', event => state.handle(event), { capture: true })
    registries.set(window, state)
  }
  return state
}

/** Extends the existing media element without replacing its metadata tracks or changing rejection semantics. */
export function videoPlaybackPlugin(player: { readonly video: HTMLVideoElement }) {
  const cancellations = windowCancellations()
  const video = player.video
  const nativePlay = video.play.bind(video)
  video.play = async () => {
    try {
      await nativePlay()
    } catch (reason) {
      if (isAbortReason(reason)) cancellations.reasons.add(reason)
      throw reason
    }
  }
  return { name: 'euframeVideoPlayback' }
}

export function isVideoPlaybackCancellation(reason: unknown): boolean {
  return typeof window !== 'undefined' && isAbortReason(reason)
    && (registries.get(window)?.reasons.has(reason) ?? false)
}

export interface VideoPlaybackRequest {
  current: () => boolean
  signal: AbortSignal
}

export async function resumeVideoPlayback(player: ArtplayerPlayback, request: VideoPlaybackRequest): Promise<void> {
  if (!request.current() || request.signal.aborted) return
  const cancel = () => player.pause()
  request.signal.addEventListener('abort', cancel, { once: true })
  try {
    await player.play()
  } catch (reason) {
    if (!isVideoPlaybackCancellation(reason)) throw reason
  } finally {
    request.signal.removeEventListener('abort', cancel)
  }
}

/** Owns one in-flight source load and resumes only the current view/session request. */
export function createVideoSourceSwitcher() {
  let loading: { player: ArtplayerPlayback, url: string, promise: Promise<void> } | undefined

  async function switchSource(player: ArtplayerPlayback, url: string, resume: boolean, request: VideoPlaybackRequest): Promise<void> {
    if (!request.current() || request.signal.aborted) {
      throw request.signal.reason ?? new DOMException('Video source request superseded', 'AbortError')
    }
    if (!loading || loading.player !== player || loading.url !== url) {
      player.pause()
      const next = { player, url, promise: player.switchUrl(url) }
      loading = next
      const finish = () => { if (loading === next) loading = undefined }
      void next.promise.then(finish, finish)
    }
    const source = loading.promise
    await new Promise<void>((resolve, reject) => {
      const finish = () => request.signal.removeEventListener('abort', cancel)
      const cancel = () => {
        finish()
        reject(request.signal.reason ?? new DOMException('Video source request cancelled', 'AbortError'))
      }
      request.signal.addEventListener('abort', cancel, { once: true })
      source.then(() => { finish(); resolve() }, (reason) => { finish(); reject(reason) })
      if (request.signal.aborted) cancel()
    })
    if (resume) await resumeVideoPlayback(player, request)
  }

  return { switchSource, clear: () => { loading = undefined } }
}
