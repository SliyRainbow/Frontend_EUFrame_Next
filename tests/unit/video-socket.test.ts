import {
  createVideoSocketClient,
  normalizeBackendDanmaku,
  type RawStompClientLike,
  type VideoSocketDanmaku
} from '../../app/services/content/video-socket'

interface FakeSubscription {
  destination: string
  callback: (frame: { body: string }) => void
  unsubscribe(): void
}

function createFakeStompClient(): { client: RawStompClientLike; subscriptions: FakeSubscription[]; published: Array<{ destination: string; body: string }> } {
  const subscriptions: FakeSubscription[] = []
  const published: Array<{ destination: string; body: string }> = []
  let connected = false
  const client: RawStompClientLike = {
    connected: false,
    onConnect: undefined,
    onWebSocketError: undefined,
    onStompError: undefined,
    activate() {
      // 同步调用 onConnect 模拟立即握手成功
      connected = true
      this.connected = true
      this.onConnect?.({})
    },
    deactivate() {
      connected = false
      this.connected = false
    },
    subscribe(destination, callback) {
      const handle: FakeSubscription = {
        destination,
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

describe('normalizeBackendDanmaku', () => {
  it('preserves valid fields and applies safe defaults', () => {
    expect(
      normalizeBackendDanmaku({ text: 'hi', time: 1.5, color: 'ff0000', mode: 0, userId: 7, resourceId: 42 })
    ).toMatchObject({ text: 'hi', time: 1.5, color: '#ff0000', mode: 0, userId: 7, resourceId: 42 })
  })

  it('falls back when fields are missing or malformed', () => {
    expect(
      normalizeBackendDanmaku({ text: null as unknown as string, time: NaN as unknown as number, color: null, mode: 9, userId: null, resourceId: null })
    ).toMatchObject({ text: '', time: 0, color: '#FFFFFF', mode: 0 })
  })

  it('clamps mode to 0 / 1 / 2', () => {
    expect(normalizeBackendDanmaku({ text: '', time: 0, color: '#fff', mode: 1 } as VideoSocketDanmaku).mode).toBe(1)
    expect(normalizeBackendDanmaku({ text: '', time: 0, color: '#fff', mode: 2 } as VideoSocketDanmaku).mode).toBe(2)
    expect(normalizeBackendDanmaku({ text: '', time: 0, color: '#fff', mode: 99 } as unknown as VideoSocketDanmaku).mode).toBe(0)
  })
})

describe('createVideoSocketClient', () => {
  it('connects via the injected factory and reports connection state', async () => {
    const fake = createFakeStompClient()
    const factory = vi.fn(async () => fake.client)
    const client = createVideoSocketClient({ clientFactory: factory })

    expect(client.isConnected()).toBe(false)
    await client.connect()

    expect(factory).toHaveBeenCalledTimes(1)
    expect(client.isConnected()).toBe(true)
  })

  it('subscribes to /topic/video.{id} and parses inbound frames into VideoSocketDanmaku', async () => {
    const fake = createFakeStompClient()
    const client = createVideoSocketClient({ clientFactory: async () => fake.client })
    await client.connect()

    const received: VideoSocketDanmaku[] = []
    client.subscribeDanmaku('42', (msg) => received.push(msg))

    expect(fake.subscriptions).toHaveLength(1)
    expect(fake.subscriptions[0]!.destination).toBe('/topic/video.42')

    fake.subscriptions[0]!.callback({
      body: JSON.stringify({ text: '前排打卡', time: 1.5, color: 'ff66cc', mode: 0, userId: 7, resourceId: 42 })
    })

    expect(received).toHaveLength(1)
    expect(received[0]).toMatchObject({ text: '前排打卡', color: '#ff66cc', mode: 0 })
  })

  it('subscribes to /topic/video.stats.{id} and surfaces the watching count', async () => {
    const fake = createFakeStompClient()
    const client = createVideoSocketClient({ clientFactory: async () => fake.client })
    await client.connect()

    const counts: number[] = []
    client.subscribeStats('42', (msg) => counts.push(msg.watching))

    fake.subscriptions[0]!.callback({ body: JSON.stringify({ watching: 5 }) })
    fake.subscriptions[0]!.callback({ body: JSON.stringify({ watching: -2 }) })
    fake.subscriptions[0]!.callback({ body: JSON.stringify({}) })

    // 负数会被夹紧到 0，缺字段也是 0
    expect(counts).toEqual([5, 0, 0])
  })

  it('publishes /app/video.send.{id} with a normalised DanmakuDTO body', async () => {
    const fake = createFakeStompClient()
    const client = createVideoSocketClient({ clientFactory: async () => fake.client })
    await client.connect()

    client.sendDanmaku('42', { text: '冲鸭', time: 12.34, color: '#ff66cc', mode: 1 })

    expect(fake.published).toHaveLength(1)
    expect(fake.published[0]!.destination).toBe('/app/video.send.42')
    const body = JSON.parse(fake.published[0]!.body)
    expect(body).toMatchObject({
      text: '冲鸭',
      time: 12.34,
      color: '#ff66cc',
      mode: 1,
      resourceId: 42
    })
  })

  it('throws when sending before connect()', async () => {
    const fake = createFakeStompClient()
    const client = createVideoSocketClient({ clientFactory: async () => fake.client })
    expect(() => client.sendDanmaku('42', { text: 'x', time: 0 })).toThrow(/未连接/)
  })

  it('rejects connect() when the underlying socket reports an error', async () => {
    const factory = vi.fn(async () => ({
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
    }) as unknown as RawStompClientLike)
    const client = createVideoSocketClient({ clientFactory: factory })

    await expect(client.connect()).rejects.toThrow('boom')
  })

  it('disconnect() releases the raw client and flips the connected flag', async () => {
    const fake = createFakeStompClient()
    const client = createVideoSocketClient({ clientFactory: async () => fake.client })
    await client.connect()
    expect(client.isConnected()).toBe(true)

    await client.disconnect()
    expect(client.isConnected()).toBe(false)
  })
})
