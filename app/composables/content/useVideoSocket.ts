import { onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue'
import {
  createVideoSocketClient,
  type VideoSocketClient,
  type VideoSocketDanmaku,
  type VideoSocketOptions,
  type VideoSocketSendPayload,
  type VideoSocketSubscriptionHandle
} from '../../features/content/realtime/video-socket'
import { fetchVideoEpisodeWatching } from '../../features/content/api/video-episode-stats'
import type { VideoEpisodeWatching } from '../../features/content/model/video-episode-stats'

export interface UseVideoSocketOptions extends VideoSocketOptions {
  /** 弹幕推送回调；推流过来的弹幕会立即调用，UI 层用它驱动 artplayer plugin emit */
  onDanmaku?: (msg: VideoSocketDanmaku) => void
  /** 在看人数推送回调；可与内置 watching ref 同时使用 */
  onStats?: (msg: VideoEpisodeWatching) => void
  /** 测试钩子：注入预先构造好的 client，跳过 STOMP 连接 */
  clientOverride?: VideoSocketClient
  /** 初始在看人数（来自 REST /stats），WebSocket 连上后会被覆盖 */
  initialWatching?: number
  /** Test seam for the initial REST snapshot loaded after the broker confirms the subscription. */
  statsFetcher?: typeof fetchVideoEpisodeWatching
}

/**
 * 视频实时通道组合式：包装订阅生命周期、状态 ref 与发送 API。
 */
export function useVideoSocket(articleId: Ref<string> | string, options: UseVideoSocketOptions = {}) {
  const idRef: Ref<string> = typeof articleId === 'string' ? ref(articleId) : articleId

  const client = shallowRef<VideoSocketClient | null>(options.clientOverride ?? null)
  const connected = ref(false)
  const watching = ref<number>(options.initialWatching ?? 0)
  const error = ref<unknown>(null)

  let danmakuSub: VideoSocketSubscriptionHandle | null = null
  let statsSub: VideoSocketSubscriptionHandle | null = null
  let disposed = false
  let statsRevision = 0

  function ensureClient(): VideoSocketClient {
    if (!client.value) {
      client.value = createVideoSocketClient({
        wsBase: options.wsBase,
        apiBase: options.apiBase,
        authToken: options.authToken,
        getAuthToken: options.getAuthToken,
        deviceId: options.deviceId,
        reconnectDelay: options.reconnectDelay,
        clientFactory: options.clientFactory
      })
    }
    return client.value
  }

  function teardownSubscriptions() {
    try {
      danmakuSub?.unsubscribe()
    } catch (_e) {
      // 忽略：unsubscribe 在断连后可能抛错
    }
    try {
      statsSub?.unsubscribe()
    } catch (_e) {
      // 忽略
    }
    danmakuSub = null
    statsSub = null
  }

  function bindSubscriptions(currentId: string) {
    const c = client.value
    if (!c) return
    teardownSubscriptions()
    watching.value = 0
    statsRevision++
    try {
      danmakuSub = c.subscribeDanmaku(currentId, (msg) => {
        options.onDanmaku?.(msg)
      })
      statsSub = c.subscribeStats(currentId, (msg) => {
        statsRevision++
        watching.value = msg.watching
        options.onStats?.(msg)
      }, () => {
        void syncInitialWatching(currentId)
      })
    } catch (err) {
      error.value = err
    }
  }

  async function syncInitialWatching(currentId: string) {
    const revision = statsRevision
    try {
      const fetchStats = options.statsFetcher ?? fetchVideoEpisodeWatching
      const snapshot = await fetchStats(currentId, { baseURL: options.apiBase })
      if (disposed || idRef.value !== currentId || statsRevision !== revision) return
      watching.value = snapshot.watching
      options.onStats?.(snapshot)
    } catch (_err) {
      // The live subscription remains authoritative when the optional snapshot fails.
    }
  }

  async function connect(): Promise<void> {
    if (typeof window === 'undefined') return
    if (disposed) return
    error.value = null
    const c = ensureClient()
    try {
      await c.connect()
      if (disposed) return
      connected.value = true
      const currentId = idRef.value
      if (currentId) bindSubscriptions(currentId)
    } catch (err) {
      error.value = err
      connected.value = false
    }
  }

  async function disconnect(): Promise<void> {
    teardownSubscriptions()
    if (!client.value) return
    try {
      await client.value.disconnect()
    } catch (_err) {
      // 忽略：disconnect 期间的异常不应影响 UI
    } finally {
      connected.value = false
    }
  }

  function sendDanmaku(payload: VideoSocketSendPayload): void {
    const c = client.value
    const currentId = idRef.value
    if (!c || !currentId) {
      throw new Error('视频通道未就绪，弹幕发送失败')
    }
    c.sendDanmaku(currentId, payload)
  }

  // articleId 切换时自动重订阅
  watch(idRef, (next, prev) => {
    if (next === prev) return
    if (!client.value || !connected.value) return
    if (next) bindSubscriptions(next)
    else teardownSubscriptions()
  })

  function flushOnUnload() {
    if (typeof window === 'undefined') return
    // 不 await——unload 阶段没机会等
    void disconnect()
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flushOnUnload)
    window.addEventListener('beforeunload', flushOnUnload)
  }

  onBeforeUnmount(() => {
    disposed = true
    if (typeof window !== 'undefined') {
      window.removeEventListener('pagehide', flushOnUnload)
      window.removeEventListener('beforeunload', flushOnUnload)
    }
    void disconnect()
  })

  return {
    connected,
    watching,
    error,
    connect,
    disconnect,
    sendDanmaku
  }
}
