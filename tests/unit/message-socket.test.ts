import {
  createMessageSocketClient,
  type RawStompClientLike
} from '../../app/features/message/realtime/socket'
import type { ChatMessageDTO } from '../../app/features/message/api/messages'

interface FakeSubscription {
  destination: string
  headers?: Record<string, string>
  callback: (frame: { body: string }) => void
  unsubscribe(): void
}

function createFakeStompClient(): {
  client: RawStompClientLike
  subscriptions: FakeSubscription[]
  published: Array<{ destination: string; body: string }>
} {
  const subscriptions: FakeSubscription[] = []
  const published: Array<{ destination: string; body: string }> = []
  let connected = false
  const client: RawStompClientLike = {
    connected: false,
    onConnect: undefined,
    onWebSocketError: undefined,
    onStompError: undefined,
    activate() {
      connected = true
      this.connected = true
      this.onConnect?.({})
    },
    deactivate() {
      connected = false
      this.connected = false
    },
    subscribe(destination, callback, headers) {
      const handle: FakeSubscription = {
        destination,
        headers,
        callback,
        unsubscribe() {
          const idx = subscriptions.indexOf(handle)
          if (idx >= 0) subscriptions.splice(idx, 1)
        }
      }
      subscriptions.push(handle)
      return { unsubscribe: () => handle.unsubscribe() }
    },
    publish({ destination, body }) {
      if (!connected) throw new Error('not connected')
      published.push({ destination, body })
    }
  }
  return { client, subscriptions, published }
}

function makeMessage(overrides: Partial<ChatMessageDTO> = {}): ChatMessageDTO {
  return {
    id: '1',
    senderId: '2',
    receiverId: '3',
    content: 'hi',
    type: 1,
    status: 1,
    createdAt: '2026-05-16T10:00:00',
    ...overrides
  }
}

describe('createMessageSocketClient', () => {
  it('accepts a bounded read watermark without losing bigint precision', async () => {
    const fake = createFakeStompClient()
    const client = createMessageSocketClient({ clientFactory: async () => fake.client })
    await client.connect()
    const handler = vi.fn()
    client.subscribeReadBulk(handler)
    fake.subscriptions[0]!.callback({ body: JSON.stringify({ readerId: '42', readThroughId: '9223372036854775807' }) })
    expect(handler).toHaveBeenCalledWith({ readerId: '42', readThroughId: '9223372036854775807' })
  })
  it('connects via the injected factory and reports connection state', async () => {
    const fake = createFakeStompClient()
    const factory = vi.fn(async () => fake.client)
    const client = createMessageSocketClient({ clientFactory: factory })

    expect(client.isConnected()).toBe(false)
    await client.connect()

    expect(factory).toHaveBeenCalledTimes(1)
    expect(client.isConnected()).toBe(true)
  })

  it('subscribes /user/exchange/amq.direct/messages and parses inbound frames as ChatMessageDTO', async () => {
    const fake = createFakeStompClient()
    const client = createMessageSocketClient({ clientFactory: async () => fake.client })
    await client.connect()

    const received: ChatMessageDTO[] = []
    client.subscribeMessages((msg) => received.push(msg))

    expect(fake.subscriptions).toHaveLength(1)
    expect(fake.subscriptions[0]!.destination).toBe('/user/exchange/amq.direct/messages')
    expect(fake.subscriptions[0]!.headers).toEqual({
      durable: 'false',
      'auto-delete': 'true',
      exclusive: 'true',
      'x-expires': '600000'
    })

    fake.subscriptions[0]!.callback({
      body: JSON.stringify(makeMessage({ id: '99', content: '在吗' }))
    })

    expect(received).toHaveLength(1)
    expect(received[0]).toMatchObject({ id: '99', content: '在吗' })
  })

  it('subscribes /user/exchange/amq.direct/read and parses both raw-number and JSON-number bodies', async () => {
    const fake = createFakeStompClient()
    const client = createMessageSocketClient({ clientFactory: async () => fake.client })
    await client.connect()

    const ids: string[] = []
    client.subscribeRead((id) => ids.push(id))

    fake.subscriptions[0]!.callback({ body: '42' })
    fake.subscriptions[0]!.callback({ body: '"77"' })
    fake.subscriptions[0]!.callback({ body: 'not-a-number' })

    expect(ids).toEqual(['42', '77'])
  })

  it('accepts conversation watermarks and rejects legacy arrays', async () => {
    const fake = createFakeStompClient()
    const client = createMessageSocketClient({ clientFactory: async () => fake.client })
    await client.connect()
    const handler = vi.fn()
    client.subscribeReadBulk(handler)
    expect(fake.subscriptions[0]!.destination).toBe('/user/exchange/amq.direct/read-bulk')
    fake.subscriptions[0]!.callback({ body: JSON.stringify({ readerId: '7', readThroughId: '103' }) })
    for (const invalid of [[1, 2, 3], { wrong: true }, [], ['a', 'b']]) {
      fake.subscriptions[0]!.callback({ body: JSON.stringify(invalid) })
    }
    expect(handler).toHaveBeenCalledExactlyOnceWith({ readerId: '7', readThroughId: '103' })
  })

  it('publishes /app/private-message with a normalized JSON body and forwards clientId when given', async () => {
    const fake = createFakeStompClient()
    const client = createMessageSocketClient({ clientFactory: async () => fake.client })
    await client.connect()

    client.sendMessage({ receiverId: 7, content: '冲鸭' })
    client.sendMessage({ receiverId: 7, content: '再来一条', clientId: 'tmp-abc' })

    expect(fake.published).toHaveLength(2)
    expect(fake.published[0]!.destination).toBe('/app/private-message')
    expect(JSON.parse(fake.published[0]!.body)).toEqual({ receiverId: '7', content: '冲鸭' })
    expect(JSON.parse(fake.published[1]!.body)).toEqual({ receiverId: '7', content: '再来一条', clientId: 'tmp-abc' })
  })

  it('onReady fires on every onConnect (initial + reconnect)', async () => {
    const fake = createFakeStompClient()
    const client = createMessageSocketClient({ clientFactory: async () => fake.client })

    let count = 0
    const stop = client.onReady(() => { count++ })

    await client.connect()
    expect(count).toBe(1)

    // 模拟一次 stompjs 自动重连：再触发一次 onConnect
    fake.client.onConnect?.({})
    expect(count).toBe(2)

    stop()
    fake.client.onConnect?.({})
    expect(count).toBe(2) // 已 unregister，不再增长
  })

  it('drops blank content silently rather than publishing empty frames', async () => {
    const fake = createFakeStompClient()
    const client = createMessageSocketClient({ clientFactory: async () => fake.client })
    await client.connect()

    client.sendMessage({ receiverId: 7, content: '   ' })
    expect(fake.published).toHaveLength(0)
  })

  it('publishes /app/ack with the bare message id when ack() is called', async () => {
    const fake = createFakeStompClient()
    const client = createMessageSocketClient({ clientFactory: async () => fake.client })
    await client.connect()

    client.ack(123)

    expect(fake.published).toHaveLength(1)
    expect(fake.published[0]).toMatchObject({ destination: '/app/ack', body: '123' })
  })

  it('throws localized error key when sending before connect()', async () => {
    const fake = createFakeStompClient()
    const client = createMessageSocketClient({ clientFactory: async () => fake.client })
    expect(() => client.sendMessage({ receiverId: 1, content: 'x' })).toThrow('api.message.socketNotConnected')
  })

  it('throws localized error key when message content exceeds 2000 characters', async () => {
    const fake = createFakeStompClient()
    const client = createMessageSocketClient({ clientFactory: async () => fake.client })
    await client.connect()
    expect(() => client.sendMessage({ receiverId: 1, content: 'a'.repeat(2001) })).toThrow('api.message.contentTooLong')
  })

  it('falls back to api.message.sendPrivateMessage on blank error receipts and preserves server messages', async () => {
    const fake = createFakeStompClient()
    const client = createMessageSocketClient({ clientFactory: async () => fake.client })
    await client.connect()

    const received: Array<{ clientId?: string; code?: number; message: string }> = []
    client.subscribeErrors?.((err) => received.push(err))

    fake.subscriptions[0]!.callback({ body: JSON.stringify({ clientId: 'c-1', code: 403, message: '   ' }) })
    fake.subscriptions[0]!.callback({ body: JSON.stringify({ clientId: 'c-2', code: 403, message: 'Blocked by recipient' }) })

    expect(received).toEqual([
      { clientId: 'c-1', code: 403, message: 'api.message.sendPrivateMessage' },
      { clientId: 'c-2', code: 403, message: 'Blocked by recipient' }
    ])
  })

  it('rejects connect() with api.message.socketConnectFailed on non-Error websocket failures', async () => {
    const factory = vi.fn(async () => {
      const raw: RawStompClientLike = {
        connected: false,
        onConnect: undefined,
        onWebSocketError: undefined,
        onStompError: undefined,
        activate() {
          this.onWebSocketError?.({ type: 'error' })
        },
        deactivate() {},
        subscribe() { return { unsubscribe() {} } },
        publish() {}
      }
      return raw
    })
    const client = createMessageSocketClient({ clientFactory: factory })

    await expect(client.connect()).rejects.toThrow('api.message.socketConnectFailed')
  })

  it('rejects connect() with api.message.stompProtocolError when STOMP error frame has no message', async () => {
    const factory = vi.fn(async () => {
      const raw: RawStompClientLike = {
        connected: false,
        onConnect: undefined,
        onWebSocketError: undefined,
        onStompError: undefined,
        activate() {
          this.onStompError?.({ headers: {} })
        },
        deactivate() {},
        subscribe() { return { unsubscribe() {} } },
        publish() {}
      }
      return raw
    })
    const client = createMessageSocketClient({ clientFactory: factory })

    await expect(client.connect()).rejects.toThrow('api.message.stompProtocolError')
  })

  it('rejects connect() when the underlying socket reports an error', async () => {
    const factory = vi.fn(async () => {
      const raw: RawStompClientLike = {
        connected: false,
        onConnect: undefined,
        onWebSocketError: undefined,
        onStompError: undefined,
        activate() {
          this.onWebSocketError?.(new Error('boom'))
        },
        deactivate() {},
        subscribe() { return { unsubscribe() {} } },
        publish() {}
      }
      return raw
    })
    const client = createMessageSocketClient({ clientFactory: factory })

    await expect(client.connect()).rejects.toThrow('boom')
  })

  it('disconnect() releases the raw client and flips the connected flag', async () => {
    const fake = createFakeStompClient()
    const client = createMessageSocketClient({ clientFactory: async () => fake.client })
    await client.connect()
    expect(client.isConnected()).toBe(true)

    await client.disconnect()
    expect(client.isConnected()).toBe(false)
  })

  it('publishes /app/private-message with mediaAssetId for image-only and image+caption messages', async () => {
    const fake = createFakeStompClient()
    const client = createMessageSocketClient({ clientFactory: async () => fake.client })
    await client.connect()

    client.sendMessage({ receiverId: 7, content: '', mediaAssetId: '501', clientId: 'img-1' })
    client.sendMessage({ receiverId: 7, content: '看看这张图', mediaAssetId: 502, clientId: 'img-2' })

    expect(fake.published).toHaveLength(2)
    expect(JSON.parse(fake.published[0]!.body)).toEqual({
      receiverId: '7',
      content: '',
      clientId: 'img-1',
      mediaAssetId: '501'
    })
    expect(JSON.parse(fake.published[1]!.body)).toEqual({
      receiverId: '7',
      content: '看看这张图',
      clientId: 'img-2',
      mediaAssetId: '502'
    })
  })

  it('normalizes mediaAssetId and recalledAt on incoming message frames', async () => {
    const fake = createFakeStompClient()
    const client = createMessageSocketClient({ clientFactory: async () => fake.client })
    await client.connect()

    const received: ChatMessageDTO[] = []
    client.subscribeMessages((msg) => received.push(msg))

    fake.subscriptions[0]!.callback({
      body: JSON.stringify({
        id: '101',
        senderId: '2',
        receiverId: '3',
        content: '',
        type: 2,
        status: 1,
        createdAt: '2026-05-16T10:00:00Z',
        mediaAssetId: 888,
        recalledAt: null
      })
    })
    fake.subscriptions[0]!.callback({
      body: JSON.stringify({
        id: '101',
        senderId: '2',
        receiverId: '3',
        content: '',
        type: 2,
        status: 1,
        createdAt: '2026-05-16T10:00:00Z',
        mediaAssetId: null,
        recalledAt: '2026-05-16T10:01:00Z'
      })
    })

    expect(received).toHaveLength(2)
    expect(received[0]).toMatchObject({ id: '101', mediaAssetId: '888', recalledAt: null, type: 2 })
    expect(received[1]).toMatchObject({ id: '101', mediaAssetId: null, recalledAt: '2026-05-16T10:01:00Z' })
  })
})
