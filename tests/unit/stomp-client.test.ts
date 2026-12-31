import { createRawStompClient } from '../../app/services/stompClient'

const state = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('@stomp/stompjs', () => ({ Client: class {
  active = true
  connectHeaders: Record<string, string> = {}
  beforeConnect?: () => Promise<void>
  onWebSocketError = vi.fn()
  deactivate = vi.fn(async () => { this.active = false })
  constructor(options: Record<string, unknown>) { Object.assign(this, options); state.client = this }
} }))
vi.mock('sockjs-client', () => ({ default: vi.fn() }))

interface ClientProbe {
  active: boolean
  connectHeaders: Record<string, string>
  beforeConnect(): Promise<void>
}

it('obtains fresh credentials for every handshake and retries a transient ticket failure', async () => {
  vi.useFakeTimers()
  const headers = vi.fn().mockResolvedValueOnce({ Authorization: 'first' })
    .mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ Authorization: 'renewed' })
  await createRawStompClient({ sockJsUrl: '/ws', connectHeaders: {}, getConnectHeaders: headers, reconnectDelayMs: 100 })
  const client = state.client as ClientProbe
  await client.beforeConnect()
  expect(client.connectHeaders).toEqual({ Authorization: 'first' })
  const retry = client.beforeConnect()
  await vi.advanceTimersByTimeAsync(100)
  await retry
  expect(client.connectHeaders).toEqual({ Authorization: 'renewed' })
  expect(headers).toHaveBeenCalledTimes(3)
})

it('does not apply credentials that arrive after the connection was deactivated', async () => {
  let resolve!: (headers: Record<string, string>) => void
  await createRawStompClient({ sockJsUrl: '/ws', connectHeaders: {},
    getConnectHeaders: () => new Promise((done) => { resolve = done }) })
  const client = state.client as ClientProbe
  const preparation = client.beforeConnect()
  client.active = false
  resolve({ Authorization: 'obsolete' })
  await preparation
  expect(client.connectHeaders).toEqual({})
})
