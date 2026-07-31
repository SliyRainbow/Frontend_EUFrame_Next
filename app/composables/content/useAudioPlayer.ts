import { computed, onBeforeUnmount, ref, watch, type ComputedRef, type Ref } from 'vue'
import type { MusicPlayableItem } from '../../features/content/model/music-detail'

export interface AudioAdapter {
  src: string; currentTime: number; duration: number; volume: number; muted: boolean; loop: boolean; paused: boolean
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

export function useAudioPlayer(tracks: () => MusicPlayableItem[], factory: () => AudioAdapter | null = createNativeAudioAdapter): AudioPlayerController {
  const adapter = factory()
  const activeIndex = ref(0), playing = ref(false), currentTime = ref(0), duration = ref(0), volume = ref(1), muted = ref(false)
  const repeat = ref<'off' | 'all' | 'one'>('off'), error = ref(''), loading = ref(false)
  const activeTrack = computed(() => tracks()[activeIndex.value] ?? null)
  const activeId = computed(() => activeTrack.value?.id ?? '')
  const sync = () => { if (!adapter) return; currentTime.value = adapter.currentTime || 0; duration.value = Number.isFinite(adapter.duration) ? adapter.duration : 0; playing.value = !adapter.paused }
  const fail = () => { error.value = 'audio-error'; loading.value = false; playing.value = false }
  const ready = () => { loading.value = false; sync() }
  const ended = () => {
    if (repeat.value === 'one') return void playIndex(activeIndex.value)
    if (activeIndex.value < tracks().length - 1) return void playIndex(activeIndex.value + 1)
    if (repeat.value === 'all' && tracks().length) return void playIndex(0)
    playing.value = false
  }
  adapter?.addEventListener('timeupdate', sync); adapter?.addEventListener('durationchange', sync); adapter?.addEventListener('loadedmetadata', ready); adapter?.addEventListener('canplay', ready); adapter?.addEventListener('play', sync); adapter?.addEventListener('pause', sync); adapter?.addEventListener('error', fail); adapter?.addEventListener('ended', ended)

  async function playIndex(index: number) {
    const track = tracks()[index]
    if (!adapter || !track) return
    activeIndex.value = index; error.value = ''; loading.value = true; adapter.src = track.sourceUrl; adapter.load()
    try { await adapter.play(); sync() } catch { fail() }
  }
  async function toggle() { if (!adapter || !activeTrack.value) return; if (adapter.paused) { if (adapter.src !== activeTrack.value.sourceUrl) adapter.src = activeTrack.value.sourceUrl; try { await adapter.play(); sync() } catch { fail() } } else adapter.pause() }
  function seek(value: number) { if (adapter) { adapter.currentTime = Math.max(0, Math.min(value, duration.value || value)); sync() } }
  function setVolume(value: number) { volume.value = Math.max(0, Math.min(1, value)); if (adapter) adapter.volume = volume.value }
  function toggleMute() { muted.value = !muted.value; if (adapter) adapter.muted = muted.value }
  function cycleRepeat() { repeat.value = repeat.value === 'off' ? 'all' : repeat.value === 'all' ? 'one' : 'off'; if (adapter) adapter.loop = repeat.value === 'one' }
  function previous() { if (tracks().length) void playIndex((activeIndex.value - 1 + tracks().length) % tracks().length) }
  function next() { if (tracks().length) void playIndex((activeIndex.value + 1) % tracks().length) }
  function selectTrack(id: string) { const index = tracks().findIndex(track => track.id === id); if (index >= 0) void playIndex(index) }
  function pause() { adapter?.pause(); sync() }
  watch(tracks, current => { if (activeIndex.value >= current.length) activeIndex.value = 0 })
  onBeforeUnmount(() => { adapter?.pause(); adapter?.removeEventListener('timeupdate', sync); adapter?.removeEventListener('durationchange', sync); adapter?.removeEventListener('loadedmetadata', ready); adapter?.removeEventListener('canplay', ready); adapter?.removeEventListener('play', sync); adapter?.removeEventListener('pause', sync); adapter?.removeEventListener('error', fail); adapter?.removeEventListener('ended', ended) })
  return { activeIndex, activeId, activeTrack, playing, currentTime, duration, volume, muted, repeat, error, loading, toggle, playIndex, selectTrack, seek, setVolume, toggleMute, cycleRepeat, previous, next, pause }
}
