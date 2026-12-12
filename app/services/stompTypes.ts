/**
 * STOMP 客户端的抽象接口：让单元测试可以塞一个 Mock STOMP Client。
 *
 * `@stomp/stompjs` 的 `Client` 类很重，单测里直接 import 会拖慢启动；
 * 用这个最小接口让 service 层只依赖契约，单测注入 fake 实现。
 *
 * 由 [video-socket](./content/video-socket.ts) 与 [message-socket](./message/message-socket.ts) 共享。
 */
export interface RawStompClientLike {
  activate(): void
  deactivate(): Promise<void> | void
  connected: boolean
  subscribe(
    destination: string,
    callback: (frame: { body: string }) => void,
    headers?: Record<string, string>
  ): { unsubscribe(): void }
  publish(args: { destination: string; body: string; headers?: Record<string, string> }): void
  watchForReceipt?(receiptId: string, callback: (frame: unknown) => void): void
  onConnect: ((frame: unknown) => void) | undefined
  onWebSocketError: ((err: unknown) => void) | undefined
  onStompError: ((frame: unknown) => void) | undefined
  onWebSocketClose?: (event: unknown) => void
}
