/**
 * 共用的 STOMP-over-SockJS 客户端构造与重连配置。
 *
 * 按需加载浏览器依赖，各业务通道提供目标地址及握手头生成器。
 */
import type { RawStompClientLike } from './stompTypes'

export interface RawStompClientOptions {
  /** SockJS endpoint 绝对地址。不能用 brokerURL，否则会绕开 SockJS 走原生 WebSocket。 */
  sockJsUrl: string
  connectHeaders: Record<string, string>
  /** Rebuild short-lived credentials before each initial connection or reconnect. */
  getConnectHeaders?: () => Promise<Record<string, string>> | Record<string, string>
  /** 断线重连间隔，默认 5 秒。 */
  reconnectDelayMs?: number
}

const DEFAULT_RECONNECT_DELAY_MS = 5000
const HEARTBEAT_MS = 10000
const LOCAL_WS_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])
const DEFAULT_DEV_WS_BASE = 'http://localhost:8080'

/**
 * 解析 STOMP/SockJS 后端基地址。
 *
 * 优先采用显式配置的 `wsBase`（来自 `runtimeConfig.public.wsBase`）；未配置时，
 * 浏览器非本地回环站点回退至当前页面同源地址（由反向代理承载 `/api/ws` 协议升级），
 * 本地回环开发或无浏览器上下文则回退至本地后端开发地址。
 */
export function resolveWsBase(wsBase?: string, locationHref?: string): string {
  const configured = wsBase?.trim()
  if (configured) return configured.replace(/\/+$/, '')

  const href = locationHref ?? (typeof window !== 'undefined' ? window.location?.href : undefined)
  if (href) {
    try {
      const url = new URL(href)
      if ((url.protocol === 'https:' || url.protocol === 'http:') && !LOCAL_WS_HOSTS.has(url.hostname)) {
        return url.origin
      }
    } catch {
      // 非法页面地址时回退至本地开发地址
    }
  }
  return DEFAULT_DEV_WS_BASE
}

/** 构造标准 SockJS 握手地址（`<wsBase>/api/ws`）。 */
export function resolveSockJsUrl(wsBase?: string, locationHref?: string): string {
  return `${resolveWsBase(wsBase, locationHref)}/api/ws`
}

export async function createRawStompClient(options: RawStompClientOptions): Promise<RawStompClientLike> {
  const [{ Client }, sockJsModule] = await Promise.all([
    import('@stomp/stompjs'),
    import('sockjs-client')
  ])
  const SockJS = sockJsModule.default

  const client = new Client({
    // The public proxy can buffer open-ended streams. Polling completes each
    // response and delivers STOMP frames even when WebSocket upgrades fail.
    webSocketFactory: () => new SockJS(options.sockJsUrl, undefined, { transports: ['websocket', 'xhr-polling'] }),
    connectHeaders: options.connectHeaders,
    reconnectDelay: options.reconnectDelayMs ?? DEFAULT_RECONNECT_DELAY_MS,
    heartbeatIncoming: HEARTBEAT_MS,
    heartbeatOutgoing: HEARTBEAT_MS,
    debug: () => undefined
  })
  client.beforeConnect = async () => {
    if (!options.getConnectHeaders) return
    client.connectHeaders = {}
    // A temporary ticket/network failure must neither use stale credentials nor permanently
    // disable automatic reconnection. Deactivation while awaiting a ticket prevents CONNECT.
    while (client.active) {
      try {
        const headers = await options.getConnectHeaders()
        if (client.active) client.connectHeaders = headers
        return
      } catch (error) {
        if (options.reconnectDelayMs === 0) {
          client.onWebSocketError(error)
          await client.deactivate()
          return
        }
        await new Promise(resolve => setTimeout(resolve, options.reconnectDelayMs ?? DEFAULT_RECONNECT_DELAY_MS))
      }
    }
  }

  // stompjs 的 Client 与 RawStompClientLike 结构相近但不可赋值：回调形参类型
  // （IFrame vs unknown）逆变不兼容。这是唯一的外部库边界，其余代码只依赖本地契约。
  // eslint-disable-next-line no-restricted-syntax -- 外部库类型边界，见上
  return client as unknown as RawStompClientLike
}

/** `Bearer ` 前缀归一：调用方可能拿到裸 token，也可能已经带前缀。 */
export function bearerHeader(token: string): string {
  return token.startsWith('Bearer ') ? token : `Bearer ${token}`
}

export {
  createManagedStompSocket,
  parseStompJsonBody,
  type ManagedStompSocket,
  type ManagedStompSocketOptions
} from './managedStompSocket'
