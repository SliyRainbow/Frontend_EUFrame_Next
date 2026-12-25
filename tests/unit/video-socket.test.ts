import {
  createVideoSocketClient,
  normalizeBackendDanmaku,
  type RawStompClientLike,
  type VideoSocketDanmaku
} from '../../app/features/content/realtime/videoSocket'
import * as stompTransport from '../../app/services/stompClient'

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
      normalizeBackendDanmaku({ text: 'hi', time: 1.5, color: 'ff0000', mode: 0, userId: 7, articleId: 42 })
    ).toMatchObject({ text: 'hi', time: 1.5, color: '#ff0000', mode: 0, userId: '7', articleId: '42' })
  })

  it('falls back when fields are missing or malformed', () => {
    expect(
      normalizeBackendDanmaku({ text: null as unknown as string, time: NaN as unknown as number, color: null, mode: 9, userId: null, articleId: null })
    ).toMatchObject({ text: '', time: 0, color: '#FFFFFF', mode: 0 })
  })

  it('clamps mode to 0 / 1 / 2', () => {
    expect(normalizeBackendDanmaku({ text: '', time: 0, color: '#fff', mode: 1 } as VideoSocketDanmaku).mode).toBe(1)
    expect(normalizeBackendDanmaku({ text: '', time: 0, color: '#fff', mode: 2 } as VideoSocketDanmaku).mode).toBe(2)
    expect(normalizeBackendDanmaku({ text: '', time: 0, color: '#fff', mode: 99 } as unknown as VideoSocketDanmaku).mode).toBe(0)
  })
})

describe('createVideoSocketClient', () => {
  it('notifies subscribers again after transport reconnection', async () => {
    const fake = createFakeStompClient()
    const client = createVideoSocketClient({ clientFactory: async () => fake.client })
    const ready = vi.fn()
    client.onReady(ready)
    await client.connect()
    fake.client.onConnect?.({})
    expect(ready).toHaveBeenCalledTimes(2)
    await client.disconnect()
    fake.client.onConnect?.({})
    expect(ready).toHaveBeenCalledTimes(2)
  })

  it('keeps automatic recovery available after an initial transport failure', async () => {
    const fake = createFakeStompClient()
    fake.client.activate = () => fake.client.onWebSocketError?.(new Error('temporarily offline'))
    const deactivate = vi.spyOn(fake.client, 'deactivate')
    const client = createVideoSocketClient({ clientFactory: async () => fake.client })
    const ready = vi.fn()
    client.onReady(ready)
    await expect(client.connect()).rejects.toThrow('temporarily offline')
    expect(deactivate).not.toHaveBeenCalled()
    fake.client.connected = true
    fake.client.onConnect?.({})
    expect(ready).toHaveBeenCalledOnce()
    expect(client.isConnected()).toBe(true)
    await client.disconnect()
  })

  it('does not activate a connection whose asynchronous factory finishes after disconnect', async () => {
    const fake = createFakeStompClient()
    const activate = vi.spyOn(fake.client, 'activate')
    let finish!: (client: RawStompClientLike) => void
    const client = createVideoSocketClient({ clientFactory: () => new Promise(resolve => { finish = resolve }) })
    const connecting = client.connect().catch(error => error)
    await client.disconnect()
    finish(fake.client)
    await connecting
    expect(activate).not.toHaveBeenCalled()
    expect(client.isConnected()).toBe(false)
  })

  it('uses the configured endpoint and reads a fresh ticket for each transport handshake', async () => {
    let ticket: string | null = null
    const fake = createFakeStompClient()
    const transport = vi.spyOn(stompTransport, 'createRawStompClient').mockResolvedValue(fake.client)
    const client = createVideoSocketClient({ wsBase: 'https://socket.example.test/', authToken: 'stale', getAuthToken: () => ticket })
    try {
      await client.connect()
      const options = transport.mock.calls[0]![0]
      expect(options.sockJsUrl).toBe('https://socket.example.test/api/ws')
      expect(await options.getConnectHeaders?.()).not.toHaveProperty('Authorization')
      ticket = 'fresh-ticket'
      expect(await options.getConnectHeaders?.()).toMatchObject({ Authorization: 'Bearer fresh-ticket' })
    } finally {
      await client.disconnect()
      transport.mockRestore()
    }
  })

  it('connects via the injected factory and reports connection state', async () => {
    const fake = createFakeStompClient()
    const factory = vi.fn(async () => fake.client)
    const client = createVideoSocketClient({ clientFactory: factory })

    expect(client.isConnected()).toBe(false)
    await client.connect()

    expect(factory).toHaveBeenCalledTimes(1)
    expect(client.isConnected()).toBe(true)
  })

  it('subscribes to the episode topic and parses inbound frames into VideoSocketDanmaku', async () => {
    const fake = createFakeStompClient()
    const client = createVideoSocketClient({ clientFactory: async () => fake.client })
    await client.connect()

    const received: VideoSocketDanmaku[] = []
    client.subscribeDanmaku('42', (msg) => received.push(msg))

    expect(fake.subscriptions).toHaveLength(1)
    expect(fake.subscriptions[0]!.destination).toBe('/topic/video-episode.42')

    fake.subscriptions[0]!.callback({
      body: JSON.stringify({ text: '前排打卡', time: 1.5, color: 'ff66cc', mode: 0, userId: 7, articleId: 42 })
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

  it('publishes to the episode destination with an episode-scoped body', async () => {
    const fake = createFakeStompClient()
    const client = createVideoSocketClient({ clientFactory: async () => fake.client })
    await client.connect()

    client.sendDanmaku('42', { text: '冲鸭', time: 12.34, color: '#ff66cc', mode: 1 })

    expect(fake.published).toHaveLength(1)
    expect(fake.published[0]!.destination).toBe('/app/video-episode.send.42')
    const body = JSON.parse(fake.published[0]!.body)
    expect(body).toMatchObject({
      text: '冲鸭',
      time: 12.34,
      color: '#ff66cc',
      mode: 1,
      articleId: null,
      episodeId: '42'
    })
  })

  it('uses episode-scoped topics and send destinations for 正式内容', async () => {
    const fake = createFakeStompClient()
    const client = createVideoSocketClient({ clientFactory: async () => fake.client })
    await client.connect()

    client.subscribeDanmaku('11', () => undefined)
    client.subscribeStats('11', () => undefined)
    client.sendDanmaku('11', { text: 'episode', time: 2 })

    expect(fake.subscriptions.map(item => item.destination)).toEqual([
      '/topic/video-episode.11',
      '/topic/video-episode.stats.11'
    ])
    expect(fake.published[0]!.destination).toBe('/app/video-episode.send.11')
    expect(JSON.parse(fake.published[0]!.body)).toMatchObject({ episodeId: '11', articleId: null })
  })

  it('throws when sending before connect()', async () => {
    const fake = createFakeStompClient()
    const client = createVideoSocketClient({ clientFactory: async () => fake.client })
    expect(() => client.sendDanmaku('42', { text: 'x', time: 0 })).toThrow(/未连接/)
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

describe('stompClient WebSocket base resolution', () => {
  it('prefers explicit wsBase and trims trailing slashes', () => {
    expect(stompTransport.resolveWsBase('https://next.eqmemory.cn///')).toBe('https://next.eqmemory.cn')
    expect(stompTransport.resolveSockJsUrl('https://next.eqmemory.cn/')).toBe('https://next.eqmemory.cn/api/ws')
  })

  it('falls back to page origin on non-loopback sites and local backend port on loopback dev', () => {
    expect(stompTransport.resolveWsBase(undefined, 'https://next.eqmemory.cn/video/42')).toBe('https://next.eqmemory.cn')
    expect(stompTransport.resolveSockJsUrl('', 'https://nextdev.eqmemory.cn/messages')).toBe('https://nextdev.eqmemory.cn/api/ws')
    expect(stompTransport.resolveWsBase(undefined, 'http://localhost:3000/video/42')).toBe('http://localhost:8080')
    expect(stompTransport.resolveWsBase(undefined, 'http://127.0.0.1:3000/')).toBe('http://localhost:8080')
  })
})
