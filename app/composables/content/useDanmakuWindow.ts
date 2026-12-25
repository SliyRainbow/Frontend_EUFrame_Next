import { getCurrentScope, onMounted, onScopeDispose, shallowRef, watch, type Ref } from 'vue'
import type { VideoDanmakuDTO } from '../../features/content/model/videoDetail'
import { fetchVideoEpisodeDanmaku, type VideoEpisodeDanmakuFetchOptions } from '../../features/content/api/videoEpisodeDanmaku'

const WINDOW_MS = 120_000

/** A rolling playback window avoids downloading and retaining an entire episode's history. */
export function useDanmakuWindow(episodeId: Ref<string>, options: VideoEpisodeDanmakuFetchOptions = {}) {
  const items = shallowRef<VideoDanmakuDTO[]>([])
  let controller: AbortController | null = null
  let currentWindow = -1
  let currentEpisode = ''
  let generation = 0
  let mounted = false
  let retryAfter = 0

  async function seek(seconds: number) {
    if (!mounted || !Number.isFinite(seconds) || seconds < 0 || seconds > 2_147_300 || !episodeId.value) return
    if (Date.now() < retryAfter) return
    const start = Math.floor(seconds * 1000 / WINDOW_MS) * WINDOW_MS
    if (start === currentWindow && currentEpisode === episodeId.value) return
    controller?.abort()
    controller = new AbortController()
    const expected = ++generation
    currentWindow = start
    currentEpisode = episodeId.value
    items.value = []
    try {
      const result = await fetchVideoEpisodeDanmaku(currentEpisode, { ...options, signal: controller.signal,
        fromMs: Math.max(0, start - 30_000), toMs: start + WINDOW_MS + 30_000 })
      if (expected === generation) items.value = result
    } catch {
      if (expected === generation) {
        currentWindow = -1
        retryAfter = Date.now() + 5_000
      }
    }
  }

  watch(episodeId, () => {
    generation++
    controller?.abort()
    items.value = []
    currentWindow = -1
    retryAfter = 0
    void seek(0)
  })
  onMounted(() => { mounted = true; void seek(0) })
  if (getCurrentScope()) onScopeDispose(() => { mounted = false; generation++; controller?.abort() })
  return { items, seek }
}
