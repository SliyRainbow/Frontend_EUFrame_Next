/**
 * 共享的 STOMP 传输生命周期管理器与帧体 JSON 解析工具。
 *
 * 统一封装连接去重、异步工厂取消、generation 竞态隔离、自动重连保留、
 * 断连清理策略及回调异常隔离，供各业务实时通道按选项组合复用。
 */
import type { RawStompClientLike } from './stompTypes'

export interface ManagedStompSocketOptions {
  /** 创建底层 STOMP 客户端实例的异步工厂。 */
  createClient: () => Promise<RawStompClientLike>
  /** 自动重连间隔（毫秒）；为 0 时连接失败将立即清理并停用底层客户端。 */
  reconnectDelay?: number
  /** 通道标识，用于 AbortError 取消消息。 */
  channelLabel: string
  /** 显式 disconnect() 时是否清空 readyHandlers 与 closeHandlers。 */
  clearHandlersOnDisconnect?: boolean
  /** 显式 disconnect() 时是否通知 closeHandlers。 */
  notifyCloseOnDisconnect?: boolean
  /** 触发 readyHandlers / closeHandlers 时是否隔离单个回调抛出的异常。 */
  isolateHandlerErrors?: boolean
  /** WebSocket 回调抛出非 Error 对象时的兜底错误消息。 */
  socketConnectFailedMessage?: string
  /** STOMP ERROR 帧未携带有效 headers.message 时的兜底错误消息。 */
  stompProtocolErrorMessage?: string
}

export interface ManagedStompSocket {
  connect(): Promise<void>
  disconnect(): Promise<void>
  isConnected(): boolean
  onReady(handler: () => void): () => void
  onClose(handler: () => void): () => void
  getRawClient(): RawStompClientLike | null
}

export function parseStompJsonBody<T>(body: string, warningPrefix: string, fallbackMessage: string): T | null {
  try {
    return JSON.parse(body) as T
  } catch {
    if (typeof console !== 'undefined') {
      console.warn(`${warningPrefix}${fallbackMessage}`)
    }
    return null
  }
}

export function createManagedStompSocket(options: ManagedStompSocketOptions): ManagedStompSocket {
  const {
    createClient,
    reconnectDelay,
    channelLabel,
    clearHandlersOnDisconnect = false,
    notifyCloseOnDisconnect = false,
    isolateHandlerErrors = true,
    socketConnectFailedMessage = 'WebSocket connection failed',
    stompProtocolErrorMessage = 'STOMP protocol error'
  } = options

  let raw: RawStompClientLike | null = null
  let connectingPromise: Promise<void> | null = null
  let intentionallyDisconnected = false
  let generation = 0
  let cancelConnect: (() => void) | null = null

  const readyHandlers = new Set<() => void>()
  const closeHandlers = new Set<() => void>()

  function createAbortError(): DOMException {
    return new DOMException(`${channelLabel} connection cancelled`, 'AbortError')
  }

  function invokeHandler(handler: () => void): void {
    if (!isolateHandlerErrors) {
      handler()
      return
    }
    try {
      handler()
    } catch {
      // 单个 handler 抛错不应影响其他监听者
    }
  }

  function notify(handlers: Set<() => void>): void {
    // 复制一份再迭代，以防 handler 内 unsubscribe 自己造成迭代错乱
    for (const handler of Array.from(handlers)) {
      invokeHandler(handler)
    }
  }

  function connect(): Promise<void> {
    if (connectingPromise) return connectingPromise
    intentionallyDisconnected = false
    const expected = generation
    const isCurrentGeneration = () => expected === generation && !intentionallyDisconnected

    const attempt = (raw ? Promise.resolve(raw) : createClient()).then((instance) => new Promise<void>((resolve, reject) => {
      if (!isCurrentGeneration()) {
        void instance.deactivate()
        reject(createAbortError())
        return
      }
      raw = instance
      const isCurrent = () => isCurrentGeneration() && raw === instance
      let settled = false
      const fail = (error: Error) => {
        if (settled) return
        settled = true
        reject(error)
      }
      cancelConnect = () => {
        fail(createAbortError())
      }

      // onConnect 会在首次握手和后续自动重连时触发：首次 resolve connect()，
      // 每次连接就绪均广播 readyHandlers，方便上层重建 STOMP 订阅。
      instance.onConnect = () => {
        if (!isCurrent()) return
        if (!settled) {
          settled = true
          resolve()
        }
        notify(readyHandlers)
      }
      instance.onWebSocketClose = () => {
        if (isCurrent()) notify(closeHandlers)
      }
      instance.onWebSocketError = (err) => {
        if (!isCurrent() || settled) return
        fail(err instanceof Error ? err : new Error(socketConnectFailedMessage))
      }
      instance.onStompError = (frame) => {
        if (!isCurrent() || settled) return
        const frameMessage = typeof frame === 'object' && frame && 'headers' in frame
          ? (frame as { headers?: { message?: unknown } }).headers?.message
          : undefined
        const message = typeof frameMessage === 'string' && frameMessage.trim()
          ? frameMessage.trim()
          : stompProtocolErrorMessage
        fail(new Error(message))
      }
      try {
        instance.activate()
      } catch (err) {
        fail(err instanceof Error ? err : new Error(String(err)))
      }
    })).catch(async (err) => {
      if (expected === generation) {
        if (!raw || reconnectDelay === 0) await disconnect()
        else connectingPromise = null // 保留已激活的底层 STOMP 客户端自动重连循环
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
    if (notifyCloseOnDisconnect) {
      notify(closeHandlers)
    }
    if (clearHandlersOnDisconnect) {
      readyHandlers.clear()
      closeHandlers.clear()
    }
    if (previous) await previous.deactivate()
  }

  function isConnected(): boolean {
    return Boolean(raw?.connected) && !intentionallyDisconnected
  }

  function onReady(handler: () => void): () => void {
    readyHandlers.add(handler)
    // 已经连上时立即触发一次，调用方不必为「已 ready / 还未 ready」分两条路径
    if (isConnected()) {
      invokeHandler(handler)
    }
    return () => { readyHandlers.delete(handler) }
  }

  function onClose(handler: () => void): () => void {
    closeHandlers.add(handler)
    return () => { closeHandlers.delete(handler) }
  }

  function getRawClient(): RawStompClientLike | null {
    return raw
  }

  return {
    connect,
    disconnect,
    isConnected,
    onReady,
    onClose,
    getRawClient
  }
}
