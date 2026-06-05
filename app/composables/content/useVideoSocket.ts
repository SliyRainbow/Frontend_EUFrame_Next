import { onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue'
import {
  createVideoSocketClient,
  type VideoSocketClient,
  type VideoSocketDanmaku,
  type VideoSocketOptions,
  type VideoSocketSendPayload,
  type VideoSocketStats,
  type VideoSocketSubscriptionHandle
} from '../../services/content/video-socket'

export interface UseVideoSocketOptions extends VideoSocketOptions {
  /** 弹幕推送回调；推流过来的弹幕会立即调用，UI 层用它驱动 artplayer plugin emit */
  onDanmaku?: (msg: VideoSocketDanmaku) => void
  /** 在看人数推送回调；可与内置 watching ref 同时使用 */
  onStats?: (msg: VideoSocketStats) => void
  /** 测试钩子：注入预先构造好的 client，跳过 STOMP 连接 */
  clientOverride?: VideoSocketClient
  /** 初始在看人数（来自 REST /stats），WebSocket 连上后会被覆盖 */
  initialWatching?: number
}

/**
 * 视频实时通道组合式：包装订阅生命周期、状态 ref 与发送 API。
 *
 * 设计要点：
 *   - resourceId 为 Ref 时，切换视频会自动取消旧订阅并重新订阅新 resourceId；
 *   - SSR 安全：服务端调用 connect 直接 reject，组件层捕获后保留静态 UI；
 *   - 组件卸载时自动 disconnect，避免连接泄漏。
 */
export function useVideoSocket(resourceId: Ref<string> | string, options: UseVideoSocketOptions = {}) {
  const idRef: Ref<string> = typeof resourceId === 'string' ? ref(resourceId) : resourceId

  const client = shallowRef<VideoSocketClient | null>(options.clientOverride ?? null)
  const connected = ref(false)
  const watching = ref<number>(options.initialWatching ?? 0)
  const error = ref<unknown>(null)

  let danmakuSub: VideoSocketSubscriptionHandle | null = null
  let statsSub: VideoSocketSubscriptionHandle | null = null
  let disposed = false

  function ensureClient(): VideoSocketClient {
    if (!client.value) {
      client.value = createVideoSocketClient({
        apiBase: options.apiBase,
        authToken: options.authToken,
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
    try {
      danmakuSub = c.subscribeDanmaku(currentId, (msg) => {
        options.onDanmaku?.(msg)
      })
      statsSub = c.subscribeStats(currentId, (msg) => {
        watching.value = msg.watching
        options.onStats?.(msg)
      })
    } catch (err) {
      error.value = err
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

  // resourceId 切换时自动重订阅
  watch(idRef, (next, prev) => {
    if (next === prev) return
    if (!client.value || !connected.value) return
    if (next) bindSubscriptions(next)
    else teardownSubscriptions()
  })

  // beforeunload 兜底：用户关 tab / 跳外站时 onBeforeUnmount 不触发。
  // STOMP deactivate 是异步的，浏览器 unload 阶段网络栈被打断会导致 DISCONNECT 帧发不出，
  // 但即便如此，broker 会因心跳超时最终触发 disconnect。我们这里同步 raw.deactivate()
  // 也至少争取 best-effort。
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
