import { computed, ref, watch, type ComputedRef, type Ref } from 'vue'
import {
  createAudioPlayerController,
  createNativeAudioAdapter,
  type AudioAdapter,
  type AudioPlayerController
} from '../composables/content/useAudioPlayer'
import type { MusicDetailDTO, MusicPlayableItem } from '../features/content/model/music-detail'
import type { MusicLyricsSource } from '../types/music'
import { safeImageUrl } from '../composables/ui/useSafeUrl'

/**
 * 全局音乐播放器运行时（严格客户端单例，参照 message-center.client.ts 的分层）。
 *
 * HTMLAudioElement 与 Media Session 句柄都不进入任何可序列化状态；
 * 控制器 refs 是唯一状态源，迷你条 / 沉浸层 / 详情页面板共用同一个实例。
 * 队列元数据（封面、歌词表等）随队列一起挂在运行时里，页面卸载不影响播放。
 */

export interface MusicPlayerQueueMeta {
  articleId: string
  title: string
  artist: string
  album: string
  coverUrl: string
  dominantColor?: string
  lyricsByTrackId: Record<string, MusicLyricsSource>
}

export interface MusicPlayerRuntime {
  player: AudioPlayerController
  queue: Ref<MusicPlayableItem[]>
  meta: Ref<MusicPlayerQueueMeta | null>
  immersiveOpen: Ref<boolean>
  /** 当前曲目对应的歌词源（队列元数据里按曲目 id 查找）。 */
  activeLyrics: ComputedRef<MusicLyricsSource | null>
  /**
   * 预装载队列但不打断播放：进入音乐详情页时调用，让面板的播放按钮直接可用。
   * 同一文章重复调用是无操作；更换文章会暂停当前播放并重置到第一首。
   */
  ensureQueue(detail: MusicDetailDTO): void
  /** 装载队列并从指定曲目（缺省第一首）开始播放。 */
  play(detail: MusicDetailDTO, trackId?: string): Promise<void>
  /** 停止播放并清空队列（迷你条随之隐藏）。 */
  stop(): void
}

const PREFS_STORAGE_KEY = 'euframe-music-prefs'

interface MusicPlayerPrefs {
  volume: number
  muted: boolean
  repeat: 'off' | 'all' | 'one'
}

function readPrefs(): MusicPlayerPrefs | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<MusicPlayerPrefs>
    if (typeof parsed.volume !== 'number' || typeof parsed.muted !== 'boolean') return null
    if (parsed.repeat !== 'off' && parsed.repeat !== 'all' && parsed.repeat !== 'one') return null
    return { volume: parsed.volume, muted: parsed.muted, repeat: parsed.repeat }
  } catch {
    return null
  }
}

function writePrefs(prefs: MusicPlayerPrefs) {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs))
  } catch {
    // 隐私模式 / 配额满时静默放弃持久化
  }
}

function queueMetaFromDetail(detail: MusicDetailDTO): MusicPlayerQueueMeta {
  return {
    articleId: detail.id,
    title: detail.title,
    artist: detail.artist,
    album: detail.album,
    coverUrl: detail.coverUrl,
    dominantColor: undefined,
    lyricsByTrackId: detail.lyricsByTrackId
  }
}

function absoluteArtworkUrl(coverUrl: string): string | null {
  const resolved = safeImageUrl(coverUrl)
  if (!resolved) return null
  if (typeof window === 'undefined') return resolved
  try {
    return new URL(resolved, window.location.href).toString()
  } catch {
    return null
  }
}

export function createMusicPlayerRuntime(factory: () => AudioAdapter | null = createNativeAudioAdapter): MusicPlayerRuntime {
  const queue = ref<MusicPlayableItem[]>([])
  const meta = ref<MusicPlayerQueueMeta | null>(null)
  const immersiveOpen = ref(false)
  const player = createAudioPlayerController(() => queue.value, factory)

  const saved = readPrefs()
  if (saved) {
    player.setVolume(saved.volume)
    player.muted.value = saved.muted
    // cycleRepeat 会同步 adapter.loop，直接赋值不会；循环切换到目标档位
    if (saved.repeat !== 'off') {
      for (let steps = 0; steps < 3 && player.repeat.value !== saved.repeat; steps += 1) player.cycleRepeat()
    }
  }
  watch([player.volume, player.muted, player.repeat], () => {
    writePrefs({ volume: player.volume.value, muted: player.muted.value, repeat: player.repeat.value })
  }, { deep: false })

  function syncMediaSessionMetadata() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    const track = player.activeTrack.value
    const currentMeta = meta.value
    if (!track || !currentMeta) {
      navigator.mediaSession.metadata = null
      return
    }
    const artwork = absoluteArtworkUrl(currentMeta.coverUrl)
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title || currentMeta.title,
        artist: currentMeta.artist,
        album: currentMeta.album,
        ...(artwork ? { artwork: [{ src: artwork, sizes: '512x512' }] } : {})
      })
    } catch {
      // MediaMetadata 构造在部分浏览器抛错时忽略，不影响页面内控制
    }
  }

  function syncMediaSessionState() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    navigator.mediaSession.playbackState = player.playing.value ? 'playing' : 'paused'
  }

  watch([player.activeId, meta], () => { syncMediaSessionMetadata(); syncMediaSessionState() })
  watch(player.playing, syncMediaSessionState)

  if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', () => { void player.toggle() })
      navigator.mediaSession.setActionHandler('pause', () => { player.pause() })
      navigator.mediaSession.setActionHandler('previoustrack', () => { player.previous() })
      navigator.mediaSession.setActionHandler('nexttrack', () => { player.next() })
      navigator.mediaSession.setActionHandler('seekto', details => {
        if (details && typeof details.seekTime === 'number') player.seek(details.seekTime)
      })
    } catch {
      // 部分动作在不支持的浏览器上抛 NotSupportedError，逐个忽略
    }
  }

  function ensureQueue(detail: MusicDetailDTO) {
    if (meta.value?.articleId === detail.id && queue.value.length > 0) return
    player.pause()
    queue.value = [...detail.audioSources]
    meta.value = queueMetaFromDetail(detail)
    player.activeIndex.value = 0
  }

  async function play(detail: MusicDetailDTO, trackId?: string) {
    ensureQueue(detail)
    const index = trackId ? queue.value.findIndex(track => track.id === trackId) : 0
    if (!queue.value.length) return
    if (meta.value?.articleId === detail.id && player.playing.value && player.activeIndex.value === Math.max(0, index)) return
    await player.playIndex(Math.max(0, index))
  }

  function stop() {
    player.pause()
    queue.value = []
    meta.value = null
    immersiveOpen.value = false
  }

  const activeLyrics = computed(() => {
    const currentMeta = meta.value
    if (!currentMeta) return null
    return currentMeta.lyricsByTrackId[player.activeId.value] ?? null
  })

  return { player, queue, meta, immersiveOpen, activeLyrics, ensureQueue, play, stop }
}

const musicPlayerRuntime = createMusicPlayerRuntime()

export function useMusicPlayerClientRuntime(): MusicPlayerRuntime {
  return musicPlayerRuntime
}
