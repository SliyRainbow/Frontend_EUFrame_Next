import { computed, onBeforeUnmount, ref, watch, type ComputedRef, type Ref } from 'vue'
import { resolveMediaReadRequest } from '../../features/media/api/read'
import type { MusicPlayableItem } from '../../features/content/model/musicDetail'

export interface AudioAdapter {
  src: string
  currentTime: number
  duration: number
  volume: number
  muted: boolean
  loop: boolean
  paused: boolean
  crossOrigin?: string | null
  play(): Promise<void>
  pause(): void
  load(): void
  addEventListener(name: string, listener: () => void): void
  removeEventListener(name: string, listener: () => void): void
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
  shuffle: Ref<boolean>
  error: Ref<string>
  loading: Ref<boolean>
  toggle(): Promise<void>
  playIndex(index: number): Promise<void>
  selectTrack(id: string): void
  seek(value: number): void
  setVolume(value: number): void
  toggleMute(): void
  cycleRepeat(): void
  toggleShuffle(): void
  previous(): void
  next(): void
  pause(): void
}

export function createNativeAudioAdapter(): AudioAdapter | null {
  return typeof Audio === 'undefined' ? null : new Audio()
}

function clampRandom(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0
  if (value >= 1) return 1 - Number.EPSILON
  return value
}

function buildShuffleOrder(length: number, random: () => number, pinIndex: number | null, avoidFirstIndex?: number): number[] {
  if (length <= 0) return []
  if (length === 1) return [0]

  const fisherYates = (items: number[]) => {
    for (let i = items.length - 1; i > 0; i -= 1) {
      const j = Math.floor(clampRandom(random()) * (i + 1))
      const current = items[i]!
      items[i] = items[j]!
      items[j] = current
    }
    return items
  }

  if (pinIndex !== null && pinIndex >= 0 && pinIndex < length) {
    const rest: number[] = []
    for (let i = 0; i < length; i += 1) {
      if (i !== pinIndex) rest.push(i)
    }
    return [pinIndex, ...fisherYates(rest)]
  }

  const order = fisherYates(Array.from({ length }, (_, index) => index))
  if (avoidFirstIndex !== undefined && order[0] === avoidFirstIndex) {
    const first = order[0]!
    order[0] = order[1]!
    order[1] = first
  }
  return order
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
export function createAudioPlayerController(
  tracks: () => MusicPlayableItem[],
  factory: () => AudioAdapter | null = createNativeAudioAdapter,
  random: () => number = Math.random
): AudioPlayerController & { dispose: () => void } {
  const adapter = factory()
  let playbackRequest = 0
  let grantRequest: AbortController | null = null
  let sourceIdentity = ''
  let grantExpiresAt = Number.POSITIVE_INFINITY
  let recovering = false
  let shuffleOrder: number[] = []
  let shuffleCursor = 0
  const activeIndex = ref(0), playing = ref(false), currentTime = ref(0), duration = ref(0), volume = ref(1), muted = ref(false)
  const repeat = ref<'off' | 'all' | 'one'>('off'), shuffle = ref(false), error = ref(''), loading = ref(false)
  const activeTrack = computed(() => tracks()[activeIndex.value] ?? null)
  const activeId = computed(() => activeTrack.value?.id ?? '')

  function rebuildShuffleOrder(length: number, pinIndex: number) {
    if (!shuffle.value || length <= 0) {
      shuffleOrder = []
      shuffleCursor = 0
      return
    }
    const pinned = pinIndex >= 0 && pinIndex < length ? pinIndex : 0
    shuffleOrder = buildShuffleOrder(length, random, pinned)
    shuffleCursor = 0
  }

  function ensureShuffleOrder() {
    const length = tracks().length
    if (!shuffle.value || length <= 0) {
      shuffleOrder = []
      shuffleCursor = 0
      return
    }
    if (shuffleOrder.length !== length) {
      rebuildShuffleOrder(length, activeIndex.value)
      return
    }
    if (shuffleOrder[shuffleCursor] !== activeIndex.value) {
      const found = shuffleOrder.indexOf(activeIndex.value)
      if (found >= 0) shuffleCursor = found
      else rebuildShuffleOrder(length, activeIndex.value)
    }
  }

  function syncShuffleCursor(index: number) {
    if (!shuffle.value) return
    const length = tracks().length
    if (length <= 0) {
      shuffleOrder = []
      shuffleCursor = 0
      return
    }
    if (shuffleOrder.length !== length) {
      rebuildShuffleOrder(length, index)
      return
    }
    const found = shuffleOrder.indexOf(index)
    if (found >= 0) shuffleCursor = found
    else rebuildShuffleOrder(length, index)
  }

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
    const length = tracks().length
    if (!length) {
      playing.value = false
      return
    }
    if (shuffle.value) {
      if (length < 2) {
        if (repeat.value === 'all') return void playIndex(0)
        playing.value = false
        return
      }
      ensureShuffleOrder()
      if (shuffleCursor < shuffleOrder.length - 1) {
        shuffleCursor += 1
        return void playIndex(shuffleOrder[shuffleCursor]!)
      }
      if (repeat.value === 'all') {
        const lastPlayed = shuffleOrder[shuffleCursor] ?? activeIndex.value
        shuffleOrder = buildShuffleOrder(length, random, null, lastPlayed)
        shuffleCursor = 0
        return void playIndex(shuffleOrder[0]!)
      }
      playing.value = false
      return
    }
    if (activeIndex.value < length - 1) return void playIndex(activeIndex.value + 1)
    if (repeat.value === 'all') return void playIndex(0)
    playing.value = false
  }
  const events: [string, () => void][] = [['timeupdate', sync], ['durationchange', sync], ['loadedmetadata', ready], ['canplay', ready], ['play', sync], ['pause', sync], ['error', mediaFailure], ['ended', ended]]
  for (const [name, listener] of events) adapter?.addEventListener(name, listener)

  async function playIndex(index: number) {
    const track = tracks()[index]
    if (!adapter || !track) return
    const request = ++playbackRequest
    activeIndex.value = index
    syncShuffleCursor(index)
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
  function toggleShuffle() {
    shuffle.value = !shuffle.value
    if (shuffle.value) {
      rebuildShuffleOrder(tracks().length, activeIndex.value)
    } else {
      shuffleOrder = []
      shuffleCursor = 0
    }
  }
  function previous() {
    const length = tracks().length
    if (!length) return
    if (shuffle.value) {
      if (length < 2) return void playIndex(0)
      ensureShuffleOrder()
      shuffleCursor = (shuffleCursor - 1 + shuffleOrder.length) % shuffleOrder.length
      return void playIndex(shuffleOrder[shuffleCursor]!)
    }
    void playIndex((activeIndex.value - 1 + length) % length)
  }
  function next() {
    const length = tracks().length
    if (!length) return
    if (shuffle.value) {
      if (length < 2) return void playIndex(0)
      ensureShuffleOrder()
      if (shuffleCursor < shuffleOrder.length - 1) {
        shuffleCursor += 1
        return void playIndex(shuffleOrder[shuffleCursor]!)
      }
      const lastPlayed = shuffleOrder[shuffleCursor] ?? activeIndex.value
      shuffleOrder = buildShuffleOrder(length, random, null, lastPlayed)
      shuffleCursor = 0
      return void playIndex(shuffleOrder[0]!)
    }
    void playIndex((activeIndex.value + 1) % length)
  }
  function selectTrack(id: string) { const index = tracks().findIndex(track => track.id === id); if (index >= 0) void playIndex(index) }
  function pause() { playbackRequest += 1; grantRequest?.abort(); loading.value = false; adapter?.pause(); sync() }
  function dispose() { pause(); for (const [name, listener] of events) adapter?.removeEventListener(name, listener) }
  watch(tracks, (current) => {
    if (activeIndex.value >= current.length) activeIndex.value = 0
    if (shuffle.value) rebuildShuffleOrder(current.length, activeIndex.value)
  })
  return { activeIndex, activeId, activeTrack, playing, currentTime, duration, volume, muted, repeat, shuffle, error, loading, toggle, playIndex, selectTrack, seek, setVolume, toggleMute, cycleRepeat, toggleShuffle, previous, next, pause, dispose }
}

export function useAudioPlayer(
  tracks: () => MusicPlayableItem[],
  factory: () => AudioAdapter | null = createNativeAudioAdapter,
  random: () => number = Math.random
): AudioPlayerController {
  const controller = createAudioPlayerController(tracks, factory, random)
  onBeforeUnmount(controller.dispose)
  return controller
}
