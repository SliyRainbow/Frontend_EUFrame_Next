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
      apiBase: '/api-base',
      authToken: 'stale-ticket',
      getAuthToken,
      deviceId: 'device-1'
    }))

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
