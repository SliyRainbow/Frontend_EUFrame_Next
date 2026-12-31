/**
 * 私信、已读回执和未读计数的 STOMP 通道。
 *
 * 连接独立的 wsBase，并在握手前取得短期票据。此模块维护传输和订阅生命周期，消息展示由上层负责。
 */
import type { ChatMessageDTO } from '../api/messages'
import { mapNotificationItem, type NotificationItem } from '../api/notifications'
import type { RawStompClientLike } from '../../../services/stompTypes'
import { bearerHeader, createRawStompClient, resolveSockJsUrl } from '../../../services/stompClient'
import { isValidId, normalizeId, type ApiId } from '../../../utils/id'
import { createUuid } from '../../../utils/uuid'
import { decodeTransportText } from '../../../utils/htmlEscape'

export interface MessageSocketSendPayload {
  receiverId: ApiId
  content?: string
  /** 前端乐观 UI 用的临时 id；后端会原样回带在 echo 里给原发送方 */
  clientId?: string
  /** 私有图片媒体资产 ID（PRIVATE_IMAGE） */
  mediaAssetId?: ApiId
}

export interface MessageSocketOptions {
  /**
   * WebSocket 后端绝对地址（来自 `runtimeConfig.public.wsBase`）。
   * Nitro HTTP 代理不处理 WebSocket Upgrade，需直连后端或经前置反向代理升级。
   */
  wsBase?: string
  authToken?: string
  prepareAuthToken?: () => Promise<string | null>
  reconnectDelay?: number
  /** 可选传输工厂，供测试环境替换默认 STOMP 客户端。 */
  clientFactory?: MessageSocketClientFactory
}

export interface MessageSocketSubscriptionHandle {
  unsubscribe(): void
}

export interface ConversationReadReceipt { readerId: string; readThroughId: string }

export interface MessageSocketErrorReceipt {
  clientId?: string
  code?: number
  message: string
}

export interface MessageSocketClient {
  connect(): Promise<void>
  disconnect(): Promise<void>
  isConnected(): boolean
  /** 每次底层 STOMP CONNECT（首次或重连）都会触发；返回取消注册函数 */
  onReady(handler: () => void): () => void
  onClose(handler: () => void): () => void
  /** 订阅 /user/exchange/amq.direct/messages —— 收到新消息时触发 */
  subscribeMessages(handler: (msg: ChatMessageDTO) => void, onSubscribed?: () => void): MessageSocketSubscriptionHandle
  /** 订阅 /user/exchange/amq.direct/read —— 收到对方已读回执（body 为消息 id）时触发 */
  subscribeRead(handler: (messageId: string) => void): MessageSocketSubscriptionHandle
  /** 订阅 /user/exchange/amq.direct/read-bulk —— 收到对方会话已读水位时触发 */
  subscribeReadBulk(handler: (receipt: ConversationReadReceipt) => void): MessageSocketSubscriptionHandle
  /** 订阅 /user/exchange/amq.direct/notifications —— 收到实时站内通知时触发 */
  subscribeNotifications?(handler: (item: NotificationItem) => void): MessageSocketSubscriptionHandle
  /** 订阅 /user/exchange/amq.direct/errors —— 收到私信业务拒绝回执时触发 */
  subscribeErrors?(handler: (error: MessageSocketErrorReceipt) => void): MessageSocketSubscriptionHandle
  sendMessage(payload: MessageSocketSendPayload): void
  ack(messageId: ApiId): void
}

export type { RawStompClientLike } from '../../../services/stompTypes'

const EPHEMERAL_USER_QUEUE_HEADERS: Record<string, string> = {
  durable: 'false',
  'auto-delete': 'true',
  exclusive: 'true',
  'x-expires': '600000'
}

export type MessageSocketClientFactory = (options: MessageSocketOptions) => Promise<RawStompClientLike>

const defaultClientFactory: MessageSocketClientFactory = async (options) => {
  if (typeof window === 'undefined') {
    throw new Error('MessageSocket is only available in browser environments')
  }
  const connectHeaders: Record<string, string> = {}
  if (options.authToken) connectHeaders.Authorization = bearerHeader(options.authToken)

  return createRawStompClient({
    sockJsUrl: resolveSockJsUrl(options.wsBase),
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
  const closeHandlers = new Set<() => void>()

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
      instance.onWebSocketClose = () => {
        if (current()) closeHandlers.forEach(handler => handler())
      }
      instance.onWebSocketError = (err) => {
        if (!current() || firstConnectResolved) return // 重连失败不再 reject
        firstConnectResolved = true
        reject(err instanceof Error ? err : new Error('api.message.socketConnectFailed'))
      }
      instance.onStompError = (frame) => {
        if (!current() || firstConnectResolved) return
        firstConnectResolved = true
        const frameMessage = typeof frame === 'object' && frame && 'headers' in frame
          ? (frame as { headers?: { message?: unknown } }).headers?.message
          : undefined
        const message = typeof frameMessage === 'string' && frameMessage.trim()
          ? frameMessage.trim()
          : 'api.message.stompProtocolError'
        reject(new Error(message))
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
    closeHandlers.clear()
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
        console.warn(`[MessageSocket] Failed to parse message: ${fallbackMessage}`)
      }
      return null
    }
  }

  function subscribeMessages(handler: (msg: ChatMessageDTO) => void, onSubscribed?: () => void): MessageSocketSubscriptionHandle {
    if (!raw) {
      throw new Error('MessageSocket is not connected; cannot subscribe to messages')
    }
    let subscribed = true
    const receipt = 'inbox-' + createUuid()
    if (onSubscribed && raw.watchForReceipt) {
      raw.watchForReceipt(receipt, () => {
        if (subscribed) onSubscribed()
      })
    }
    const sub = raw.subscribe('/user/exchange/amq.direct/messages', (frame) => {
      if (!subscribed) return
      const payload = parseJsonBody<ChatMessageDTO>(frame.body, 'message')
      if (!payload) return
      try {
        handler({
          ...payload,
          id: normalizeId(payload.id as ApiId, 'message id'),
          senderId: normalizeId(payload.senderId as ApiId, 'sender id'),
          receiverId: normalizeId(payload.receiverId as ApiId, 'receiver id'),
          content: decodeTransportText(payload.content ?? ''),
          mediaAssetId: payload.mediaAssetId != null ? normalizeId(payload.mediaAssetId as ApiId, 'media asset id') : null,
          recalledAt: payload.recalledAt ?? null
        })
      } catch {
        return
      }
    }, onSubscribed ? { ...EPHEMERAL_USER_QUEUE_HEADERS, receipt } : EPHEMERAL_USER_QUEUE_HEADERS)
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

  function subscribeRead(handler: (messageId: string) => void): MessageSocketSubscriptionHandle {
    if (!raw) {
      throw new Error('MessageSocket is not connected; cannot subscribe to read receipts')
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

  function subscribeReadBulk(handler: (receipt: ConversationReadReceipt) => void): MessageSocketSubscriptionHandle {
    if (!raw) {
      throw new Error('MessageSocket is not connected; cannot subscribe to bulk read receipts')
    }
    const sub = raw.subscribe('/user/exchange/amq.direct/read-bulk', (frame) => {
      const payload = parseJsonBody<unknown>(frame.body, 'read-bulk')
      if (payload && typeof payload === 'object' && 'readerId' in payload && 'readThroughId' in payload) {
        try {
          handler({ readerId: normalizeId(payload.readerId as ApiId, 'reader id'),
            readThroughId: normalizeId(payload.readThroughId as ApiId, 'read through id') })
        } catch { /* malformed receipt */ }
        return
      }

    }, EPHEMERAL_USER_QUEUE_HEADERS)
    return { unsubscribe: () => sub.unsubscribe() }
  }

  function subscribeNotifications(handler: (item: NotificationItem) => void): MessageSocketSubscriptionHandle {
    if (!raw) {
      throw new Error('MessageSocket is not connected; cannot subscribe to notifications')
    }
    const sub = raw.subscribe('/user/exchange/amq.direct/notifications', (frame) => {
      const payload = parseJsonBody<Parameters<typeof mapNotificationItem>[0]>(frame.body, 'notification')
      if (!payload || payload.id == null) return
      try {
        handler(mapNotificationItem(payload))
      } catch {
        return
      }
    }, EPHEMERAL_USER_QUEUE_HEADERS)
    return { unsubscribe: () => sub.unsubscribe() }
  }

  function subscribeErrors(handler: (error: MessageSocketErrorReceipt) => void): MessageSocketSubscriptionHandle {
    if (!raw) {
      throw new Error('MessageSocket is not connected; cannot subscribe to error receipts')
    }
    const sub = raw.subscribe('/user/exchange/amq.direct/errors', (frame) => {
      const payload = parseJsonBody<{ clientId?: unknown; code?: unknown; message?: unknown }>(frame.body, 'error')
      if (!payload || typeof payload !== 'object') return
      handler({
        clientId: typeof payload.clientId === 'string' && payload.clientId ? payload.clientId : undefined,
        code: typeof payload.code === 'number' ? payload.code : undefined,
        message: typeof payload.message === 'string' && payload.message.trim()
          ? payload.message
          : 'api.message.sendPrivateMessage'
      })
    }, EPHEMERAL_USER_QUEUE_HEADERS)
    return { unsubscribe: () => sub.unsubscribe() }
  }

  function sendMessage(payload: MessageSocketSendPayload): void {
    if (!raw || !raw.connected) {
      throw new Error('api.message.socketNotConnected')
    }
    const content = payload.content ?? ''
    const hasMedia = payload.mediaAssetId != null && String(payload.mediaAssetId).trim() !== ''
    if (!hasMedia && !content.trim()) return
    if (content.length > 2000) {
      throw new Error('api.message.contentTooLong')
    }
    const body: { receiverId: string; content: string; clientId?: string; mediaAssetId?: string } = {
      receiverId: normalizeId(payload.receiverId, 'receiver id'),
      content
    }
    if (payload.clientId) body.clientId = payload.clientId
    if (hasMedia) body.mediaAssetId = normalizeId(payload.mediaAssetId!, 'media asset id')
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
    onClose(handler) {
      closeHandlers.add(handler)
      return () => { closeHandlers.delete(handler) }
    },
    subscribeMessages,
    subscribeRead,
    subscribeReadBulk,
    subscribeNotifications,
    subscribeErrors,
    sendMessage,
    ack
  }
}
