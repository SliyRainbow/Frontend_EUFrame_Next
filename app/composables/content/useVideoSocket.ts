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
  /** REST 在看人数查询的 API 基地址，与实时连接的 wsBase 分别配置。 */
  apiBase?: string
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
export function useVideoSocket(episodeId: Ref<string> | string, options: UseVideoSocketOptions = {}) {
  const idRef: Ref<string> = typeof episodeId === 'string' ? ref(episodeId) : episodeId

  const client = shallowRef<VideoSocketClient | null>(options.clientOverride ?? null)
  const connected = ref(false)
  const watching = ref<number | null>(options.initialWatching ?? null)
  const error = ref<unknown>(null)

  let danmakuSub: VideoSocketSubscriptionHandle | null = null
  let statsSub: VideoSocketSubscriptionHandle | null = null
  let disposed = false
  let statsRevision = 0
  let bindingGeneration = 0
  let connectionGeneration = 0
  let connectPending: Promise<void> | null = null
  let stopReady: (() => void) | null = null
  let stopClose: (() => void) | null = null

  function ensureClient(): VideoSocketClient {
    if (!client.value) {
      client.value = createVideoSocketClient({
        wsBase: options.wsBase,
        authToken: options.authToken,
        getAuthToken: options.getAuthToken,
        prepareAuthToken: options.prepareAuthToken,
        deviceId: options.deviceId,
        reconnectDelay: options.reconnectDelay,
        clientFactory: options.clientFactory
      })
    }
    return client.value
  }

  function teardownSubscriptions() {
    bindingGeneration++
    statsRevision++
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
    watching.value = null
    statsRevision++
    const binding = bindingGeneration
    const current = () => !disposed && binding === bindingGeneration && idRef.value === currentId
    try {
      danmakuSub = c.subscribeDanmaku(currentId, (msg) => {
        if (!current()) return
        options.onDanmaku?.(msg)
      })
      statsSub = c.subscribeStats(currentId, (msg) => {
        if (!current()) return
        statsRevision++
        watching.value = msg.watching
        options.onStats?.(msg)
      }, () => {
        if (current()) void syncInitialWatching(currentId)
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

  function connect(): Promise<void> {
    if (typeof window === 'undefined' || disposed) return Promise.resolve()
    if (connectPending) return connectPending
    if (connected.value && client.value?.isConnected()) return Promise.resolve()
    error.value = null
    const expected = connectionGeneration
    const c = ensureClient()
    stopReady?.()
    stopClose?.()
    stopReady = c.onReady(() => {
      if (disposed || expected !== connectionGeneration) return
      error.value = null
      connected.value = true
      const currentId = idRef.value
      if (currentId) bindSubscriptions(currentId)
    })
    stopClose = c.onClose(() => {
      if (expected !== connectionGeneration) return
      connected.value = false
      teardownSubscriptions()
      watching.value = null
    })
    const pending = c.connect().catch(err => {
      if (expected === connectionGeneration && !disposed) {
        error.value = err
        connected.value = false
      }
    }).finally(() => { if (connectPending === pending) connectPending = null })
    connectPending = pending
    return pending
  }

  async function disconnect(): Promise<void> {
    connectionGeneration++
    connectPending = null
    stopReady?.()
    stopReady = null
    stopClose?.()
    stopClose = null
    teardownSubscriptions()
    connected.value = false
    watching.value = null
    if (!client.value) return
    try {
      await client.value.disconnect()
    } catch (_err) {
      // 忽略：disconnect 期间的异常不应影响 UI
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

  // 分集切换时重新订阅对应房间。
  watch(idRef, (next, prev) => {
    if (next === prev) return
    if (!client.value || !connected.value) return
    if (next) bindSubscriptions(next)
    else { teardownSubscriptions(); watching.value = null }
  })

  function flushOnUnload() {
    if (typeof window === 'undefined') return
    // 不 await——unload 阶段没机会等
    void disconnect()
  }
  function restoreFromPageCache(event: PageTransitionEvent) {
    if (event.persisted && !disposed) void connect()
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pageshow', restoreFromPageCache)
    window.addEventListener('pagehide', flushOnUnload)
    window.addEventListener('beforeunload', flushOnUnload)
  }

  onBeforeUnmount(() => {
    disposed = true
    if (typeof window !== 'undefined') {
      window.removeEventListener('pageshow', restoreFromPageCache)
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
