import { computed, onBeforeUnmount, ref, watch, type ComputedRef, type Ref } from 'vue'
import { resolveMediaReadRequest } from '../../features/content/api/media-read'
import type { MusicPlayableItem } from '../../features/content/model/music-detail'

export interface AudioAdapter {
  src: string; currentTime: number; duration: number; volume: number; muted: boolean; loop: boolean; paused: boolean
  crossOrigin?: string | null
  play(): Promise<void>; pause(): void; load(): void
  addEventListener(name: string, listener: () => void): void; removeEventListener(name: string, listener: () => void): void
}

export interface AudioPlayerController {
  activeIndex: Ref<number>
  activeId: ComputedRef<string>
  activeTrack: ComputedRef<MusicPlayableItem | null>
  playing: Ref<boolean>
  currentTime: Ref<number>
  duration: Ref<number>
  volume: Ref<number>
  muted: Ref<boolean>
  repeat: Ref<'off' | 'all' | 'one'>
  error: Ref<string>
  loading: Ref<boolean>
  toggle(): Promise<void>
  playIndex(index: number): Promise<void>
  selectTrack(id: string): void
  seek(value: number): void
  setVolume(value: number): void
  toggleMute(): void
  cycleRepeat(): void
  previous(): void
  next(): void
  pause(): void
}

export function createNativeAudioAdapter(): AudioAdapter | null {
  return typeof Audio === 'undefined' ? null : new Audio()
}

function isSameSource(currentSrc?: string | null, targetSrc?: string | null): boolean {
  if (!currentSrc || !targetSrc) return false
  if (currentSrc === targetSrc) return true
  try {
    const base = typeof location !== 'undefined' ? location.href : 'http://localhost/'
    return new URL(currentSrc, base).href === new URL(targetSrc, base).href
  } catch {
    return currentSrc.endsWith(targetSrc) || targetSrc.endsWith(currentSrc)
  }
}

/**
 * 纯控制器工厂：与组件生命周期解耦，可在模块级 / app 根级创建全局播放器。
 * 组件作用域的使用方请走 [useAudioPlayer]（附带卸载清理）。
 */
export function createAudioPlayerController(tracks: () => MusicPlayableItem[], factory: () => AudioAdapter | null = createNativeAudioAdapter): AudioPlayerController & { dispose: () => void } {
  const adapter = factory()
  let playbackRequest = 0
  let grantRequest: AbortController | null = null
  let sourceIdentity = ''
  let grantExpiresAt = Number.POSITIVE_INFINITY
  let recovering = false
  const activeIndex = ref(0), playing = ref(false), currentTime = ref(0), duration = ref(0), volume = ref(1), muted = ref(false)
  const repeat = ref<'off' | 'all' | 'one'>('off'), error = ref(''), loading = ref(false)
  const activeTrack = computed(() => tracks()[activeIndex.value] ?? null)
  const activeId = computed(() => activeTrack.value?.id ?? '')
  const sync = () => { if (!adapter) return; currentTime.value = adapter.currentTime || 0; duration.value = Number.isFinite(adapter.duration) ? adapter.duration : 0; playing.value = !adapter.paused }
  const fail = () => { error.value = 'audio-error'; loading.value = false; playing.value = false }
  const mediaFailure = () => {
    if (!recovering && sourceIdentity === activeTrack.value?.sourceUrl && grantExpiresAt <= Date.now() + 5_000) {
      recovering = true
      void playIndex(activeIndex.value).finally(() => { recovering = false })
    } else fail()
  }
  const ready = () => { loading.value = false; sync() }
  const ended = () => {
    if (repeat.value === 'one') return void playIndex(activeIndex.value)
    if (activeIndex.value < tracks().length - 1) return void playIndex(activeIndex.value + 1)
    if (repeat.value === 'all' && tracks().length) return void playIndex(0)
    playing.value = false
  }
  const events: [string, () => void][] = [['timeupdate', sync], ['durationchange', sync], ['loadedmetadata', ready], ['canplay', ready], ['play', sync], ['pause', sync], ['error', mediaFailure], ['ended', ended]]
  for (const [name, listener] of events) adapter?.addEventListener(name, listener)

  async function playIndex(index: number) {
    const track = tracks()[index]
    if (!adapter || !track) return
    const request = ++playbackRequest
    activeIndex.value = index
    error.value = ''
    loading.value = true
    grantRequest?.abort()
    const controller = new AbortController()
    grantRequest = controller
    try {
      const sameTrack = sourceIdentity === track.sourceUrl || isSameSource(adapter.src, track.sourceUrl)
      if (!sameTrack || grantExpiresAt <= Date.now() + 5_000) {
        const position = sameTrack ? adapter.currentTime : 0
        const access = await resolveMediaReadRequest(track.sourceUrl, { signal: controller.signal })
        if (request !== playbackRequest) return
        // Historical external audio may not offer CORS; site grants declare their credential policy.
        adapter.crossOrigin = access.expiresAt ? (access.credentials === 'include' ? 'use-credentials' : 'anonymous') : null
        adapter.src = access.url
        sourceIdentity = track.sourceUrl
        grantExpiresAt = access.expiresAt ? Date.parse(access.expiresAt) : Number.POSITIVE_INFINITY
        adapter.load()
        if (position > 0) adapter.currentTime = position
      }
      await adapter.play()
      if (request === playbackRequest) ready()
    } catch (reason) {
      // load() / pause() cancels pending play promises. A previous track must never
      // overwrite the loading or error state of the track the user just selected.
      if (request !== playbackRequest) return
      if (reason && typeof reason === 'object' && 'name' in reason && reason.name === 'AbortError') {
        loading.value = false
        sync()
        return
      }
      fail()
    }
  }
  async function toggle() {
    if (!adapter || !activeTrack.value) return
    if (adapter.paused) {
      await playIndex(activeIndex.value)
    } else {
      pause()
    }
  }
  function seek(value: number) { if (adapter) { adapter.currentTime = Math.max(0, Math.min(value, duration.value || value)); sync() } }
  function setVolume(value: number) { volume.value = Math.max(0, Math.min(1, value)); if (adapter) adapter.volume = volume.value }
  function toggleMute() { muted.value = !muted.value; if (adapter) adapter.muted = muted.value }
  function cycleRepeat() { repeat.value = repeat.value === 'off' ? 'all' : repeat.value === 'all' ? 'one' : 'off'; if (adapter) adapter.loop = repeat.value === 'one' }
  function previous() { if (tracks().length) void playIndex((activeIndex.value - 1 + tracks().length) % tracks().length) }
  function next() { if (tracks().length) void playIndex((activeIndex.value + 1) % tracks().length) }
  function selectTrack(id: string) { const index = tracks().findIndex(track => track.id === id); if (index >= 0) void playIndex(index) }
  function pause() { playbackRequest += 1; grantRequest?.abort(); loading.value = false; adapter?.pause(); sync() }
  function dispose() { pause(); for (const [name, listener] of events) adapter?.removeEventListener(name, listener) }
  watch(tracks, current => { if (activeIndex.value >= current.length) activeIndex.value = 0 })
  return { activeIndex, activeId, activeTrack, playing, currentTime, duration, volume, muted, repeat, error, loading, toggle, playIndex, selectTrack, seek, setVolume, toggleMute, cycleRepeat, previous, next, pause, dispose }
}

export function useAudioPlayer(tracks: () => MusicPlayableItem[], factory: () => AudioAdapter | null = createNativeAudioAdapter): AudioPlayerController {
  const controller = createAudioPlayerController(tracks, factory)
  onBeforeUnmount(controller.dispose)
  return controller
}
