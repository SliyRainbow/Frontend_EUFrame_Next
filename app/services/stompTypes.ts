/**
 * 底层 STOMP 传输客户端最小契约接口。
 *
 * 解耦业务实时通道与 `@stomp/stompjs` 运行时实例，便于按需异步加载并在单元测试中注入轻量替身；
 * 由 `features/content/realtime/videoSocket.ts` 与 `features/message/realtime/socket.ts` 共享。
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
  publish(args: { destination: string, body: string, headers?: Record<string, string> }): void
  watchForReceipt?(receiptId: string, callback: (frame: unknown) => void): void
  onConnect: ((frame: unknown) => void) | undefined
  onWebSocketError: ((err: unknown) => void) | undefined
  onStompError: ((frame: unknown) => void) | undefined
  onWebSocketClose?: (event: unknown) => void
}
