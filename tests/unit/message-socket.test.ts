import {
  createMessageSocketClient,
  type RawStompClientLike
} from '../../app/features/message/realtime/message-socket'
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
    expect(handler).toHaveBeenCalledWith([], { readerId: '42', readThroughId: '9223372036854775807' })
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

  it('subscribes /user/exchange/amq.direct/read-bulk and parses JSON arrays of message ids', async () => {
    const fake = createFakeStompClient()
    const client = createMessageSocketClient({ clientFactory: async () => fake.client })
    await client.connect()

    const batches: string[][] = []
    client.subscribeReadBulk((ids) => batches.push(ids))

    expect(fake.subscriptions[0]!.destination).toBe('/user/exchange/amq.direct/read-bulk')

    fake.subscriptions[0]!.callback({ body: JSON.stringify([1, 2, 3]) })
    // 非数组 / 空数组 / 非数字应被丢弃
    fake.subscriptions[0]!.callback({ body: JSON.stringify({ wrong: true }) })
    fake.subscriptions[0]!.callback({ body: JSON.stringify([]) })
    fake.subscriptions[0]!.callback({ body: JSON.stringify(['a', 'b']) })
    fake.subscriptions[0]!.callback({ body: JSON.stringify([99, 'x', 100]) })

    expect(batches).toEqual([['1', '2', '3'], ['99', '100']])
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

  it('throws when sending before connect()', async () => {
    const fake = createFakeStompClient()
    const client = createMessageSocketClient({ clientFactory: async () => fake.client })
    expect(() => client.sendMessage({ receiverId: 1, content: 'x' })).toThrow(/未连接/)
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
})
