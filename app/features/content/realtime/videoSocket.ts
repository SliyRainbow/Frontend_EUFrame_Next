/**
 * 以分集标识订阅弹幕及在看人数，并发送实时弹幕。
 *
 * 连接独立的 wsBase，握手使用短期票据；业务组合函数维护播放器与订阅的联动生命周期。
 */
import type { RawStompClientLike } from '../../../services/stompTypes'
import {
  bearerHeader,
  createManagedStompSocket,
  createRawStompClient,
  parseStompJsonBody,
  resolveSockJsUrl
} from '../../../services/stompClient'
import { normalizeId, type ApiId } from '../../../utils/id'
import { decodeTransportText } from '../../../utils/htmlEscape'
import { createUuid } from '../../../utils/uuid'
import type { VideoEpisodeWatching } from '../model/videoEpisodeStats'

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
   * WebSocket 后端绝对地址（来自 `runtimeConfig.public.wsBase`）。
   * Nitro HTTP 代理不处理 WebSocket Upgrade，需直连后端或经前置反向代理升级。
   */
  wsBase?: string
  /** Bearer Token，连接时通过 STOMP CONNECT 帧的 Authorization 头透传 */
  authToken?: string
  /** 延迟读取最新 WS ticket，避免 setup 时 token 仍为 null。优先级高于 authToken。 */
  getAuthToken?: () => string | null | undefined
  prepareAuthToken?: () => Promise<string | null>
  /** 浏览器端持久设备标识；匿名观看时供服务端去重统计并发在看人数。 */
  deviceId?: string
  /** 自动重连间隔（毫秒）；0 表示禁用。 */
  reconnectDelay?: number
  /** 可选传输工厂，供测试环境替换默认 STOMP 客户端。 */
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
  subscribeDanmaku(episodeId: string, handler: (msg: VideoSocketDanmaku) => void): VideoSocketSubscriptionHandle
  subscribeStats(
    episodeId: string,
    handler: (msg: VideoEpisodeWatching) => void,
    onSubscribed?: () => void
  ): VideoSocketSubscriptionHandle
  sendDanmaku(episodeId: string, payload: VideoSocketSendPayload): void
}

export type { RawStompClientLike } from '../../../services/stompTypes'

export type VideoSocketClientFactory = (options: VideoSocketOptions) => Promise<RawStompClientLike>

const HISTORICAL_DANMAKU_DEFAULT_COLOR = '#FFFFFF'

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

/** 规整服务端弹幕载荷：与 `videoDetail.ts` 中的弹幕传输结构对齐。 */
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
    sockJsUrl: resolveSockJsUrl(options.wsBase),
    connectHeaders: {},
    getConnectHeaders,
    reconnectDelayMs: options.reconnectDelay
  })
}

const VIDEO_PARSE_WARNING_PREFIX = '[VideoSocket] 解析消息失败：'

/** 创建 VideoSocketClient 实例（不会立即连接，需调用 connect()） */
export function createVideoSocketClient(options: VideoSocketOptions = {}): VideoSocketClient {
  const factory = options.clientFactory ?? defaultClientFactory
  const socket = createManagedStompSocket({
    createClient: () => factory(options),
    reconnectDelay: options.reconnectDelay,
    channelLabel: 'Video',
    clearHandlersOnDisconnect: false,
    notifyCloseOnDisconnect: true,
    isolateHandlerErrors: true,
    socketConnectFailedMessage: 'WebSocket 连接失败',
    stompProtocolErrorMessage: 'STOMP 协议错误'
  })

  function subscribeDanmaku(episodeId: string, handler: (msg: VideoSocketDanmaku) => void): VideoSocketSubscriptionHandle {
    const raw = socket.getRawClient()
    if (!raw) {
      throw new Error('VideoSocket 尚未连接，无法订阅弹幕')
    }
    const safeEpisodeId = normalizeId(episodeId, 'episode id')
    const destination = `/topic/video-episode.${safeEpisodeId}`
    const sub = raw.subscribe(destination, (frame) => {
      const payload = parseStompJsonBody<BackendDanmakuDTO | VideoSocketDanmaku>(
        frame.body,
        VIDEO_PARSE_WARNING_PREFIX,
        'danmaku'
      )
      if (!payload) return
      handler(normalizeBackendDanmaku(payload))
    })
    return { unsubscribe: () => sub.unsubscribe() }
  }

  function subscribeStats(
    episodeId: string,
    handler: (msg: VideoEpisodeWatching) => void,
    onSubscribed?: () => void
  ): VideoSocketSubscriptionHandle {
    const raw = socket.getRawClient()
    if (!raw) {
      throw new Error('VideoSocket 尚未连接，无法订阅在看人数')
    }
    const safeEpisodeId = normalizeId(episodeId, 'episode id')
    const destination = `/topic/video-episode.stats.${safeEpisodeId}`
    let subscribed = true
    const receiptId = `video-stats-${safeEpisodeId}-${createUuid()}`
    if (onSubscribed && raw.watchForReceipt) {
      raw.watchForReceipt(receiptId, () => {
        if (subscribed) onSubscribed()
      })
    }
    const sub = raw.subscribe(destination, (frame) => {
      if (!subscribed) return
      const payload = parseStompJsonBody<{ watching?: number }>(frame.body, VIDEO_PARSE_WARNING_PREFIX, 'stats')
      if (!payload) return
      const value = typeof payload.watching === 'number' && Number.isFinite(payload.watching)
        ? Math.max(0, Math.floor(payload.watching))
        : 0
      handler({ watching: value })
    }, { receipt: receiptId })
    if (onSubscribed && !raw.watchForReceipt) {
      queueMicrotask(() => {
        if (subscribed) onSubscribed()
      })
    }
    return {
      unsubscribe: () => {
        subscribed = false
        sub.unsubscribe()
      }
    }
  }

  function sendDanmaku(episodeId: string, payload: VideoSocketSendPayload): void {
    const raw = socket.getRawClient()
    if (!raw || !raw.connected) {
      throw new Error('VideoSocket 未连接，弹幕发送失败')
    }
    const safeEpisodeId = normalizeId(episodeId, 'episode id')
    const body: BackendDanmakuDTO = {
      text: payload.text,
      time: payload.time,
      color: payload.color ?? HISTORICAL_DANMAKU_DEFAULT_COLOR,
      mode: payload.mode ?? 0,
      userId: null,
      articleId: null,
      episodeId: safeEpisodeId
    }
    raw.publish({
      destination: `/app/video-episode.send.${safeEpisodeId}`,
      body: JSON.stringify(body),
      headers: { 'content-type': 'application/json' }
    })
  }

  return {
    connect: socket.connect,
    disconnect: socket.disconnect,
    isConnected: socket.isConnected,
    onReady: socket.onReady,
    onClose: socket.onClose,
    subscribeDanmaku,
    subscribeStats,
    sendDanmaku
  }
}
