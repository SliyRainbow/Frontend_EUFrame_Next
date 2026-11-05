/**
 * STOMP-over-SockJS 客户端的唯一构造入口。
 *
 * 私信与视频实时通道原本各自复制了一份「动态 import → 解 SockJS default →
 * 组装 Client → 断言成本地契约」的逻辑；参数漂移（心跳、重连间隔）不会被任何用例发现。
 * 这里收敛成一个适配器，两个通道只提供各自的 URL 与连接头。
 *
 * 动态 import 是必需的：`@stomp/stompjs` 与 `sockjs-client` 都依赖浏览器全局，
 * 顶层 import 会污染 SSR，也会拖慢单测启动。
 */
import type { RawStompClientLike } from './stomp-types'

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

export async function createRawStompClient(options: RawStompClientOptions): Promise<RawStompClientLike> {
  const [{ Client }, sockJsModule] = await Promise.all([
    import('@stomp/stompjs'),
    import('sockjs-client')
  ])
  const SockJS = (sockJsModule as { default?: unknown }).default ?? sockJsModule

  const client = new Client({
    webSocketFactory: () => new (SockJS as new (url: string) => unknown)(options.sockJsUrl) as never,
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
