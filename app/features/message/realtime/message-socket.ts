/**
 * 消息中心 STOMP 通道：与 [content/video-socket.ts](../content/video-socket.ts) 同款分层。
 *
 * 后端契约（参考 euframe-message ChatController + WebSocketConfig + MessageService）：
 *   - SockJS endpoint: <apiBase>/api/ws
 *   - CONNECT 帧带 Authorization: Bearer <jwt>，后端 ChannelInterceptor 据此解出当前用户
 *   - 客户端 → 服务端：
 *       /app/private-message  发送私信，body = { receiverId, content, clientId? }
 *       /app/ack              已读回执，body = messageId 字符串
 *   - 服务端 → 客户端：
 *       /user/exchange/amq.direct/messages    推新消息（双向都收，带 clientId 给原发送方做乐观 UI 匹配）
 *       /user/exchange/amq.direct/read        推单条已读回执（ack 触发），body = messageId 数字
 *       /user/exchange/amq.direct/read-bulk   推批量已读回执（对方调 markConversationAsRead），body = number[]
 *
 * 重连策略：
 *   - 底层 @stomp/stompjs 自带重连，但 subscribe 不会自动恢复——必须在每次 onConnect
 *     里重建订阅。本文件用 onReady 钩子把这件事抽象出去，让消费方（useMessageCenter）
 *     在每次 ready 里重新调用 subscribeMessages/subscribeRead/subscribeReadBulk。
 *
 * 跟视频弹幕通道独立的原因：
 *   - 不同的连接生命周期：私信连接随登录态全程保活；弹幕连接随视频页打开/关闭
 *   - 不同的订阅维度：user destinations vs topic destinations
 *   - 把它们放在一个 client 里会让任意一方的重连影响另一方
 */
import type { ChatMessageDTO } from '../api/messages'
import type { RawStompClientLike } from '../../../services/stomp-types'
import { bearerHeader, createRawStompClient } from '../../../services/stomp-client'
import { isValidId, normalizeId, type ApiId } from '../../../utils/id'
import { decodeTransportText } from '../../../utils/html-escape'

export interface MessageSocketSendPayload {
  receiverId: ApiId
  content: string
  /** 前端乐观 UI 用的临时 id；后端会原样回带在 echo 里给原发送方 */
  clientId?: string
}

export interface MessageSocketOptions {
  /**
   * WebSocket 后端绝对地址（如 http://localhost:8080）。WS 不能走 nitro proxy
   * （nitro 的 routeRules.proxy 不处理 Upgrade 头），必须直连后端。
   */
  wsBase?: string
  /** @deprecated REST 用的 apiBase；WS 请用 wsBase。保留这个字段是为了兼容老调用点。 */
  apiBase?: string
  authToken?: string
  prepareAuthToken?: () => Promise<string | null>
  reconnectDelay?: number
  /** 测试钩子：注入自定义 STOMP Client 工厂；生产环境无需传 */
  clientFactory?: MessageSocketClientFactory
}

export interface MessageSocketSubscriptionHandle {
  unsubscribe(): void
}

export interface ConversationReadReceipt { readerId: string; readThroughId: string }

export interface MessageSocketClient {
  connect(): Promise<void>
  disconnect(): Promise<void>
  isConnected(): boolean
  /** 每次底层 STOMP CONNECT（首次或重连）都会触发；返回取消注册函数 */
  onReady(handler: () => void): () => void
  /** 订阅 /user/exchange/amq.direct/messages —— 收到新消息时触发 */
  subscribeMessages(handler: (msg: ChatMessageDTO) => void): MessageSocketSubscriptionHandle
  /** 订阅 /user/exchange/amq.direct/read —— 收到对方已读回执（body 为消息 id）时触发 */
  subscribeRead(handler: (messageId: string) => void): MessageSocketSubscriptionHandle
  /** 订阅 /user/exchange/amq.direct/read-bulk —— 收到对方批量已读（body 为消息 id 数组）时触发 */
  subscribeReadBulk(handler: (messageIds: string[], receipt?: ConversationReadReceipt) => void): MessageSocketSubscriptionHandle
  sendMessage(payload: MessageSocketSendPayload): void
  ack(messageId: ApiId): void
}

/** 抽象接口：让单元测试可以塞一个 Mock STOMP Client */
export type { RawStompClientLike } from '../../../services/stomp-types'

const EPHEMERAL_USER_QUEUE_HEADERS: Record<string, string> = {
  durable: 'false',
  'auto-delete': 'true',
  exclusive: 'true',
  'x-expires': '600000'
}

export type MessageSocketClientFactory = (options: MessageSocketOptions) => Promise<RawStompClientLike>

function trimTrailingSlash(url: string): string {
  return url.endsWith('/') ? url.slice(0, -1) : url
}

/**
 * 解析 WS 后端地址。优先级：
 *   1. 显式传入的 wsBase（推荐：runtimeConfig.public.wsBase）
 *   2. 旧 apiBase 字段（向后兼容；新代码不要再传）
 *   3. 默认 http://localhost:8080（dev 兜底）
 *
 * 不再 fallback 到 window.location.origin —— 那会让 WS 经过 nitro proxy，
 * 导致 Upgrade 头被剥掉、握手失败。
 */
function resolveWsBase(options: MessageSocketOptions): string {
  if (options.wsBase && options.wsBase.trim()) return trimTrailingSlash(options.wsBase.trim())
  if (options.apiBase && options.apiBase.trim()) return trimTrailingSlash(options.apiBase.trim())
  return 'http://localhost:8080'
}

function resolveSockJsUrl(options: MessageSocketOptions): string {
  return `${resolveWsBase(options)}/api/ws`
}

const defaultClientFactory: MessageSocketClientFactory = async (options) => {
  if (typeof window === 'undefined') {
    throw new Error('MessageSocket 仅在浏览器端可用')
  }
  const connectHeaders: Record<string, string> = {}
  if (options.authToken) connectHeaders.Authorization = bearerHeader(options.authToken)

  return createRawStompClient({
    sockJsUrl: resolveSockJsUrl(options),
    connectHeaders,
    getConnectHeaders: options.prepareAuthToken ? async () => {
      const ticket = await options.prepareAuthToken!()
      if (!ticket) throw new Error('WebSocket ticket is unavailable')
      return { Authorization: bearerHeader(ticket) }
    } : undefined,
    reconnectDelayMs: options.reconnectDelay
  })
}

export function createMessageSocketClient(options: MessageSocketOptions = {}): MessageSocketClient {
  const factory = options.clientFactory ?? defaultClientFactory

  let raw: RawStompClientLike | null = null
  let connectingPromise: Promise<void> | null = null
  let intentionallyDisconnected = false
  let firstConnectResolved = false
  let generation = 0
  let cancelConnect: (() => void) | null = null

  // 重连恢复用：每次底层 STOMP CONNECT（首次或重连）都广播一次。
  // useMessageCenter 在 ready 里重建 subscribeMessages/subscribeRead/subscribeReadBulk。
  const readyHandlers = new Set<() => void>()

  function ensureRaw(expected: number): Promise<RawStompClientLike> {
    if (raw) return Promise.resolve(raw)
    return factory(options).then((instance) => {
      if (expected !== generation || intentionallyDisconnected) {
        void instance.deactivate()
        throw new DOMException('Message connection cancelled', 'AbortError')
      }
      raw = instance
      return instance
    })
  }

  async function connect(): Promise<void> {
    if (connectingPromise) return connectingPromise
    intentionallyDisconnected = false
    const expected = generation
    connectingPromise = ensureRaw(expected).then((instance) => new Promise<void>((resolve, reject) => {
      if (expected !== generation || intentionallyDisconnected) {
        reject(new DOMException('Message connection cancelled', 'AbortError'))
        return
      }
      const current = () => expected === generation && !intentionallyDisconnected && raw === instance
      cancelConnect = () => {
        if (!firstConnectResolved) reject(new DOMException('Message connection cancelled', 'AbortError'))
      }
      // onConnect 会被底层 stompjs 在每次 CONNECT 时调用：第一次 resolve connect()，
      // 后续重连时只触发 readyHandlers。这是 stompjs 自动重连的官方做法，subscribe
      // 不会自动恢复，必须在每次 onConnect 里重新调用 subscribe。
      instance.onConnect = () => {
        if (!current()) return
        if (!firstConnectResolved) {
          firstConnectResolved = true
          resolve()
        }
        // 复制一份再迭代，以防 handler 内 unsubscribe 自己造成迭代错乱
        for (const handler of Array.from(readyHandlers)) {
          try { handler() } catch (_e) { /* 单个 handler 抛错不应影响其他 */ }
        }
      }
      instance.onWebSocketError = (err) => {
        if (!current() || firstConnectResolved) return // 重连失败不再 reject
        firstConnectResolved = true
        reject(err instanceof Error ? err : new Error('WebSocket 连接失败'))
      }
      instance.onStompError = (frame) => {
        if (!current() || firstConnectResolved) return
        firstConnectResolved = true
        reject(new Error(typeof frame === 'object' && frame && 'headers' in frame
          ? String((frame as { headers?: { message?: string } }).headers?.message ?? 'STOMP 协议错误')
          : 'STOMP 协议错误'))
      }
      try {
        instance.activate()
      } catch (err) {
        if (firstConnectResolved) return
        firstConnectResolved = true
        reject(err)
      }
    })).catch(async (err) => {
      if (expected === generation) {
        if (!raw || options.reconnectDelay === 0) await disconnect()
        else { connectingPromise = null; firstConnectResolved = false }
      }
      throw err
    })
    return connectingPromise
  }

  async function disconnect(): Promise<void> {
    intentionallyDisconnected = true
    generation++
    cancelConnect?.()
    cancelConnect = null
    readyHandlers.clear()
    const previous = raw
    raw = null
    connectingPromise = null
    firstConnectResolved = false
    if (previous) await previous.deactivate()
  }

  function isConnected(): boolean {
    return Boolean(raw?.connected) && !intentionallyDisconnected
  }

  function onReady(handler: () => void): () => void {
    readyHandlers.add(handler)
    // 已经连上时立即触发一次，调用方不必为「已 ready / 还未 ready」分两条路径
    if (raw?.connected && !intentionallyDisconnected) {
      try { handler() } catch (_e) { /* ignore */ }
    }
    return () => { readyHandlers.delete(handler) }
  }

  function parseJsonBody<T>(body: string, fallbackMessage: string): T | null {
    try {
      return JSON.parse(body) as T
    } catch {
      if (typeof console !== 'undefined') {
        console.warn(`[MessageSocket] 解析消息失败：${fallbackMessage}`)
      }
      return null
    }
  }

  function subscribeMessages(handler: (msg: ChatMessageDTO) => void): MessageSocketSubscriptionHandle {
    if (!raw) {
      throw new Error('MessageSocket 尚未连接，无法订阅消息')
    }
    const sub = raw.subscribe('/user/exchange/amq.direct/messages', (frame) => {
      const payload = parseJsonBody<ChatMessageDTO>(frame.body, 'message')
      if (!payload) return
      try {
        handler({
          ...payload,
          id: normalizeId(payload.id as ApiId, 'message id'),
          senderId: normalizeId(payload.senderId as ApiId, 'sender id'),
          receiverId: normalizeId(payload.receiverId as ApiId, 'receiver id'),
          content: decodeTransportText(payload.content)
        })
      } catch {
        return
      }
    }, EPHEMERAL_USER_QUEUE_HEADERS)
    return { unsubscribe: () => sub.unsubscribe() }
  }

  function subscribeRead(handler: (messageId: string) => void): MessageSocketSubscriptionHandle {
    if (!raw) {
      throw new Error('MessageSocket 尚未连接，无法订阅已读回执')
    }
    const sub = raw.subscribe('/user/exchange/amq.direct/read', (frame) => {
      // body 既可能是 JSON 数字，也可能是裸字符串数字（取决于 SimpMessagingTemplate 的序列化器）
      const trimmed = frame.body.trim()
      try {
        const value = (trimmed.startsWith('"') ? JSON.parse(trimmed) : trimmed) as ApiId
        const messageId = normalizeId(value, 'message id')
        if (isValidId(messageId)) handler(messageId)
      } catch {
        return
      }
    }, EPHEMERAL_USER_QUEUE_HEADERS)
    return { unsubscribe: () => sub.unsubscribe() }
  }

  function subscribeReadBulk(handler: (messageIds: string[], receipt?: ConversationReadReceipt) => void): MessageSocketSubscriptionHandle {
    if (!raw) {
      throw new Error('MessageSocket 尚未连接，无法订阅批量已读回执')
    }
    const sub = raw.subscribe('/user/exchange/amq.direct/read-bulk', (frame) => {
      const payload = parseJsonBody<unknown>(frame.body, 'read-bulk')
      if (payload && typeof payload === 'object' && 'readerId' in payload && 'readThroughId' in payload) {
        try {
          handler([], { readerId: normalizeId(payload.readerId as ApiId, 'reader id'),
            readThroughId: normalizeId(payload.readThroughId as ApiId, 'read through id') })
        } catch { /* malformed receipt */ }
        return
      }
      if (!Array.isArray(payload)) return
      const ids: string[] = []
      for (const v of payload) {
        try {
          const messageId = normalizeId(v as ApiId, 'message id')
          if (isValidId(messageId)) ids.push(messageId)
        } catch { /* skip malformed ids */ }
      }
      if (ids.length > 0) handler(ids)
    }, EPHEMERAL_USER_QUEUE_HEADERS)
    return { unsubscribe: () => sub.unsubscribe() }
  }

  function sendMessage(payload: MessageSocketSendPayload): void {
    if (!raw || !raw.connected) {
      throw new Error('MessageSocket 未连接，私信发送失败')
    }
    if (!payload.content || !payload.content.trim()) return
    if (payload.content.length > 2000) {
      throw new Error('消息内容不能超过 2000 个字符')
    }
    const body: { receiverId: string; content: string; clientId?: string } = {
      receiverId: normalizeId(payload.receiverId, 'receiver id'),
      content: payload.content
    }
    if (payload.clientId) body.clientId = payload.clientId
    raw.publish({
      destination: '/app/private-message',
      body: JSON.stringify(body),
      headers: { 'content-type': 'application/json' }
    })
  }

  function ack(messageId: ApiId): void {
    if (!raw || !raw.connected) return
    raw.publish({
      destination: '/app/ack',
      body: normalizeId(messageId, 'message id')
    })
  }

  return {
    connect,
    disconnect,
    isConnected,
    onReady,
    subscribeMessages,
    subscribeRead,
    subscribeReadBulk,
    sendMessage,
    ack
  }
}

export const __testing = {
  resolveSockJsUrl,
  resolveWsBase
}
