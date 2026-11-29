import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'
import { useVideoSocket } from '../../app/composables/content/useVideoSocket'
import type { RawStompClientLike } from '../../app/features/content/realtime/video-socket'
import type { VideoEpisodeWatching } from '../../app/features/content/model/video-episode-stats'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}

describe('useVideoSocket', () => {
  it('restores current subscriptions after reconnect and rejects frames from the previous episode', async () => {
    const subscriptions: Array<{ destination: string, callback: (frame: { body: string }) => void }> = []
    const raw: RawStompClientLike = {
      connected: false, onConnect: undefined, onWebSocketError: undefined, onStompError: undefined,
      activate() { this.connected = true; this.onConnect?.({}) },
      deactivate() { this.connected = false },
      subscribe(destination, callback) { subscriptions.push({ destination, callback }); return { unsubscribe() {} } },
      publish() {}
    }
    let socket!: ReturnType<typeof useVideoSocket>
    const episode = ref('42')
    const onDanmaku = vi.fn()
    const statsFetcher = vi.fn(async () => ({ watching: 1 }))
    mount(defineComponent({ setup() {
      socket = useVideoSocket(episode, { clientFactory: async () => raw, onDanmaku, statsFetcher })
      return () => null
    } }))
    await socket.connect()
    await flushPromises()
    const oldStats = subscriptions[1]!.callback
    const oldDanmaku = subscriptions[0]!.callback
    raw.connected = false
    raw.onWebSocketClose?.({})
    expect(socket.connected.value).toBe(false)
    episode.value = '43'
    await flushPromises()
    raw.connected = true
    raw.onConnect?.({})
    await flushPromises()
    expect(subscriptions.slice(-2).map(item => item.destination)).toEqual(['/topic/video-episode.43', '/topic/video-episode.stats.43'])
    subscriptions.at(-1)!.callback({ body: JSON.stringify({ watching: 4 }) })
    oldStats({ body: JSON.stringify({ watching: 99 }) })
    oldDanmaku({ body: JSON.stringify({ text: 'old episode', time: 1 }) })
    expect(socket.watching.value).toBe(4)
    expect(socket.connected.value).toBe(true)
    expect(onDanmaku).not.toHaveBeenCalled()
    window.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: true }))
    await flushPromises()
    expect(socket.connected.value).toBe(false)
    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
    await flushPromises()
    expect(socket.connected.value).toBe(true)
    expect(subscriptions.at(-1)?.destination).toBe('/topic/video-episode.stats.43')
  })

  it('does not restore a delayed watching snapshot after disconnect', async () => {
    const snapshot = deferred<VideoEpisodeWatching>()
    const raw: RawStompClientLike = {
      connected: false, onConnect: undefined, onWebSocketError: undefined, onStompError: undefined,
      activate() { this.connected = true; this.onConnect?.({}) }, deactivate() { this.connected = false },
      subscribe() { return { unsubscribe() {} } }, publish() {}
    }
    let socket!: ReturnType<typeof useVideoSocket>
    mount(defineComponent({ setup() {
      socket = useVideoSocket(ref('42'), { clientFactory: async () => raw, statsFetcher: () => snapshot.promise })
      return () => null
    } }))
    await socket.connect()
    await flushPromises()
    await socket.disconnect()
    snapshot.resolve({ watching: 9 })
    await flushPromises()
    expect(socket.watching.value).toBeNull()
    expect(socket.connected.value).toBe(false)
  })

  it('forwards websocket configuration and does not let an older REST snapshot overwrite live stats', async () => {
    let statsHandler: ((frame: { body: string }) => void) | undefined
    let receiptHandler: ((frame?: unknown) => void) | undefined
    const raw: RawStompClientLike = {
      connected: false,
      onConnect: undefined,
      onWebSocketError: undefined,
      onStompError: undefined,
      activate() { this.connected = true; this.onConnect?.({}) },
      deactivate() { this.connected = false },
      subscribe(destination, callback) {
        if (destination.includes('.stats.')) statsHandler = callback
        return { unsubscribe() {} }
      },
      publish() {},
      watchForReceipt(_receiptId, callback) { receiptHandler = callback }
    }
    const clientFactory = vi.fn(async () => raw)
    const snapshot = deferred<VideoEpisodeWatching>()
    const statsFetcher = vi.fn(() => snapshot.promise)
    const getAuthToken = vi.fn(() => 'fresh-ticket')
    let socket!: ReturnType<typeof useVideoSocket>

    const wrapper = mount(defineComponent({
      setup() {
        socket = useVideoSocket(ref('42'), {
          wsBase: 'https://ws.example.test',
          apiBase: '/api-base',
          authToken: 'stale-ticket',
          getAuthToken,
          deviceId: 'device-1',
          clientFactory,
          statsFetcher
        })
        return () => null
      }
    }))

    await socket.connect()
    expect(clientFactory).toHaveBeenCalledWith(expect.objectContaining({
      wsBase: 'https://ws.example.test',
      authToken: 'stale-ticket',
      getAuthToken,
      deviceId: 'device-1'
    }))
    expect(clientFactory).toHaveBeenCalledWith(expect.not.objectContaining({ apiBase: '/api-base' }))

    receiptHandler?.()
    await Promise.resolve()
    expect(statsFetcher).toHaveBeenCalledWith('42', { baseURL: '/api-base' })
    statsHandler?.({ body: JSON.stringify({ watching: 7 }) })
    snapshot.resolve({ watching: 2 })
    await flushPromises()

    expect(socket.watching.value).toBe(7)
    wrapper.unmount()
  })
})
