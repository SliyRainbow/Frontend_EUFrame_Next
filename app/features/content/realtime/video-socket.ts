/**
 * 视频实时通道：基于 STOMP-over-SockJS 与后端 WebSocketConfig 对接。
 *
 * 后端契约（episode 是唯一弹幕房间标识）：
 *   - SockJS endpoint: <apiBase>/api/ws
 *   - 客户端 → 服务端发送弹幕：destination = /app/video-episode.send.{episodeId}
 *   - 服务端 → 客户端推送弹幕：destination = /topic/video-episode.{episodeId}
 *   - 服务端 → 客户端推送在看人数：destination = /topic/video-episode.stats.{episodeId}
 *     （服务端在订阅/退订/断连时自动广播）
 *
 * 该模块只承载“传输层”——STOMP Client + 订阅/发布 API；
 * UI 层通过 useVideoSocket 组合式封装订阅生命周期。
 */
import type { RawStompClientLike } from '../../../services/stomp-types'
import { bearerHeader, createRawStompClient } from '../../../services/stomp-client'
import { normalizeId, type ApiId } from '../../../utils/id'
import { decodeTransportText } from '../../../utils/html-escape'
import type { VideoEpisodeWatching } from '../model/video-episode-stats'
interface BackendDanmakuDTO {
  text: string
  time: number
  color?: string | null
  mode?: number | null
  userId?: ApiId | null
  articleId?: ApiId | null
  episodeId?: string | number | null
}

export interface VideoSocketDanmaku {
  text: string
  /** 视频时间点 (秒) */
  time: number
  color: string
  /** 0 滚动 / 1 顶部 / 2 底部 */
  mode: 0 | 1 | 2
  userId?: string | null
  articleId?: string | null
  episodeId?: string | number | null
}

export interface VideoSocketSendPayload {
  text: string
  time: number
  color?: string
  mode?: 0 | 1 | 2
}

export interface VideoSocketOptions {
  /**
   * WebSocket 后端绝对地址（如 http://localhost:8080）。WS 必须直连后端——
   * nitro proxy 不处理 Upgrade 头，会让握手失败。
   */
  wsBase?: string
  /** @deprecated REST 用的 baseURL；WS 请用 wsBase */
  apiBase?: string
  /** Bearer Token，连接时通过 STOMP CONNECT 帧的 Authorization 头透传 */
  authToken?: string
  /** 延迟读取最新 WS ticket，避免 setup 时 token 仍为 null。优先级高于 authToken。 */
  getAuthToken?: () => string | null | undefined
  prepareAuthToken?: () => Promise<string | null>
  /** 唯一的设备 ID；未登录时后端用它做在看人数维度，避免一个浏览器多次开窗户被算成多人 */
  deviceId?: string
  /** 自动重连间隔（毫秒）；0 表示禁用 */
  reconnectDelay?: number
  /** 测试钩子：注入自定义 STOMP Client 工厂；生产环境无需传 */
  clientFactory?: VideoSocketClientFactory
}

export interface VideoSocketSubscriptionHandle {
  unsubscribe(): void
}

export interface VideoSocketClient {
  connect(): Promise<void>
  disconnect(): Promise<void>
  isConnected(): boolean
  /** Fired on every successful transport connection, including automatic reconnection. */
  onReady(handler: () => void): () => void
  onClose(handler: () => void): () => void
  subscribeDanmaku(articleId: string, handler: (msg: VideoSocketDanmaku) => void): VideoSocketSubscriptionHandle
  subscribeStats(
    articleId: string,
    handler: (msg: VideoEpisodeWatching) => void,
    onSubscribed?: () => void
  ): VideoSocketSubscriptionHandle
  sendDanmaku(articleId: string, payload: VideoSocketSendPayload): void
}

/** 抽象接口：让单元测试可以塞一个 Mock STOMP Client */
export type { RawStompClientLike } from '../../../services/stomp-types'

export type VideoSocketClientFactory = (options: VideoSocketOptions) => Promise<RawStompClientLike>

const HISTORICAL_DANMAKU_DEFAULT_COLOR = '#FFFFFF'

function trimTrailingSlash(url: string): string {
  return url.endsWith('/') ? url.slice(0, -1) : url
}

/**
 * WS 后端地址解析。优先 wsBase；apiBase 仅作向后兼容。
 * 不 fallback 到 window.location.origin——那会让 WS 走 nitro proxy 导致握手失败。
 */
function resolveWsBase(options: VideoSocketOptions): string {
  if (options.wsBase && options.wsBase.trim()) return trimTrailingSlash(options.wsBase.trim())
  if (options.apiBase && options.apiBase.trim()) return trimTrailingSlash(options.apiBase.trim())
  return 'http://localhost:8080'
}

function resolveSockJsUrl(options: VideoSocketOptions): string {
  return `${resolveWsBase(options)}/api/ws`
}

function resolveAuthToken(options: VideoSocketOptions): string | undefined {
  if (options.getAuthToken) return options.getAuthToken() ?? undefined
  return options.authToken
}

function normalizeOptionalId(value: ApiId | null | undefined, field: string): string | null {
  if (value === null || value === undefined) return null
  try {
    return normalizeId(value, field)
  } catch {
    return null
  }
}

/** 历史弹幕规整：与 video-detail.ts 中的 BackendDanmakuDTO → VideoDanmakuDTO 对齐 */
export function normalizeBackendDanmaku(raw: BackendDanmakuDTO | VideoSocketDanmaku): VideoSocketDanmaku {
  const text = typeof raw.text === 'string' ? decodeTransportText(raw.text) : ''
  const time = typeof raw.time === 'number' && Number.isFinite(raw.time) ? raw.time : 0
  const color = typeof raw.color === 'string' && raw.color.trim()
    ? raw.color.startsWith('#') ? raw.color : `#${raw.color}`
    : HISTORICAL_DANMAKU_DEFAULT_COLOR
  const modeRaw = typeof raw.mode === 'number' ? raw.mode : 0
  const mode: 0 | 1 | 2 = modeRaw === 1 ? 1 : modeRaw === 2 ? 2 : 0
  return {
    text,
    time,
    color,
    mode,
    userId: normalizeOptionalId(raw.userId, 'danmaku user id'),
    articleId: normalizeOptionalId(raw.articleId, 'danmaku article id'),
    episodeId: 'episodeId' in raw ? raw.episodeId ?? null : null
  }
}

/** 默认 client 工厂：动态加载 @stomp/stompjs + sockjs-client，避免 SSR 污染 */
const defaultClientFactory: VideoSocketClientFactory = async (options) => {
  if (typeof window === 'undefined') {
    throw new Error('VideoSocket 仅在浏览器端可用')
  }
  async function getConnectHeaders() {
    const connectHeaders: Record<string, string> = {}
    const authToken = options.prepareAuthToken ? await options.prepareAuthToken() : resolveAuthToken(options)
    if (authToken) connectHeaders.Authorization = bearerHeader(authToken)
    if (options.deviceId) connectHeaders['x-device-id'] = options.deviceId
    return connectHeaders
  }

  return createRawStompClient({
    sockJsUrl: resolveSockJsUrl(options),
    connectHeaders: {},
    getConnectHeaders,
    reconnectDelayMs: options.reconnectDelay
  })
}

/** 创建 VideoSocketClient 实例（不会立即连接，需调用 connect()） */
export function createVideoSocketClient(options: VideoSocketOptions = {}): VideoSocketClient {
  const factory = options.clientFactory ?? defaultClientFactory

  let raw: RawStompClientLike | null = null
  let connectingPromise: Promise<void> | null = null
  let intentionallyDisconnected = false
  let generation = 0
  let cancelConnect: (() => void) | null = null
  const readyHandlers = new Set<() => void>()
  const closeHandlers = new Set<() => void>()

  function notify(handlers: Set<() => void>) {
    for (const handler of [...handlers]) handler()
  }

  function connect(): Promise<void> {
    if (connectingPromise) return connectingPromise
    intentionallyDisconnected = false
    const expected = generation
    const current = () => expected === generation && !intentionallyDisconnected
    const attempt = (raw ? Promise.resolve(raw) : factory(options)).then((instance) => new Promise<void>((resolve, reject) => {
      if (!current()) {
        void instance.deactivate()
        reject(new DOMException('Video connection cancelled', 'AbortError'))
        return
      }
      raw = instance
      let settled = false
      const fail = (error: Error) => {
        if (settled) return
        settled = true
        reject(error)
      }
      cancelConnect = () => fail(new DOMException('Video connection cancelled', 'AbortError'))
      instance.onConnect = () => {
        if (!current() || raw !== instance) return
        if (!settled) { settled = true; resolve() }
        notify(readyHandlers)
      }
      instance.onWebSocketClose = () => {
        if (current() && raw === instance) notify(closeHandlers)
      }
      instance.onWebSocketError = (err) => {
        if (current()) fail(err instanceof Error ? err : new Error('WebSocket 连接失败'))
      }
      instance.onStompError = (frame) => {
        if (!current()) return
        fail(new Error(typeof frame === 'object' && frame && 'headers' in frame
          ? String((frame as { headers?: { message?: string } }).headers?.message ?? 'STOMP 协议错误')
          : 'STOMP 协议错误'))
      }
      try {
        instance.activate()
      } catch (err) {
        fail(err instanceof Error ? err : new Error(String(err)))
      }
    })).catch(async (err) => {
      if (expected === generation) {
        if (!raw || options.reconnectDelay === 0) await disconnect()
        else connectingPromise = null // The active STOMP transport still owns its retry loop.
      }
      throw err
    })
    connectingPromise = attempt
    return connectingPromise
  }

  async function disconnect(): Promise<void> {
    intentionallyDisconnected = true
    generation++
    cancelConnect?.()
    cancelConnect = null
    const previous = raw
    raw = null
    connectingPromise = null
    notify(closeHandlers)
    if (previous) await previous.deactivate()
  }

  function isConnected(): boolean {
    return Boolean(raw?.connected) && !intentionallyDisconnected
  }

  function onReady(handler: () => void) {
    readyHandlers.add(handler)
    if (isConnected()) handler()
    return () => { readyHandlers.delete(handler) }
  }

  function onClose(handler: () => void) {
    closeHandlers.add(handler)
    return () => { closeHandlers.delete(handler) }
  }

  function parseJsonBody<T>(body: string, fallbackMessage: string): T | null {
    try {
      return JSON.parse(body) as T
    } catch {
      if (typeof console !== 'undefined') {
        console.warn(`[VideoSocket] 解析消息失败：${fallbackMessage}`)
      }
      return null
    }
  }

  function subscribeDanmaku(articleId: string, handler: (msg: VideoSocketDanmaku) => void): VideoSocketSubscriptionHandle {
    if (!raw) {
      throw new Error('VideoSocket 尚未连接，无法订阅弹幕')
    }
    const destination = `/topic/video-episode.${articleId}`
    const sub = raw.subscribe(destination, (frame) => {
      const payload = parseJsonBody<BackendDanmakuDTO | VideoSocketDanmaku>(frame.body, 'danmaku')
      if (!payload) return
      handler(normalizeBackendDanmaku(payload))
    })
    return { unsubscribe: () => sub.unsubscribe() }
  }

  function subscribeStats(
    articleId: string,
    handler: (msg: VideoEpisodeWatching) => void,
    onSubscribed?: () => void
  ): VideoSocketSubscriptionHandle {
    if (!raw) {
      throw new Error('VideoSocket 尚未连接，无法订阅在看人数')
    }
    const destination = `/topic/video-episode.stats.${articleId}`
    const receiptId = `video-stats-${articleId}-${Date.now()}-${Math.random().toString(36).slice(2)}`
    if (onSubscribed && raw.watchForReceipt) raw.watchForReceipt(receiptId, onSubscribed)
    const sub = raw.subscribe(destination, (frame) => {
      const payload = parseJsonBody<{ watching?: number }>(frame.body, 'stats')
      if (!payload) return
      const value = typeof payload.watching === 'number' && Number.isFinite(payload.watching)
        ? Math.max(0, Math.floor(payload.watching))
        : 0
      handler({ watching: value })
    }, { receipt: receiptId })
    if (onSubscribed && !raw.watchForReceipt) queueMicrotask(onSubscribed)
    return { unsubscribe: () => sub.unsubscribe() }
  }

  function sendDanmaku(articleId: string, payload: VideoSocketSendPayload): void {
    if (!raw || !raw.connected) {
      throw new Error('VideoSocket 未连接，弹幕发送失败')
    }
    const body: BackendDanmakuDTO = {
      text: payload.text,
      time: payload.time,
      color: payload.color ?? HISTORICAL_DANMAKU_DEFAULT_COLOR,
      mode: payload.mode ?? 0,
      userId: null,
      articleId: null,
      episodeId: articleId
    }
    raw.publish({
      destination: `/app/video-episode.send.${articleId}`,
      body: JSON.stringify(body),
      headers: { 'content-type': 'application/json' }
    })
  }

  return {
    connect,
    disconnect,
    isConnected,
    onReady,
    onClose,
    subscribeDanmaku,
    subscribeStats,
    sendDanmaku
  }
}

export const __testing = {
  resolveSockJsUrl,
  resolveWsBase,
  resolveAuthToken
}
