import {
  createManagedStompSocket,
  parseStompJsonBody
} from '../../app/services/managedStompSocket'
import type { RawStompClientLike } from '../../app/services/stompTypes'
import { createMessageSocketClient } from '../../app/features/message/realtime/socket'
import { createVideoSocketClient } from '../../app/features/content/realtime/videoSocket'

interface FakeRawClientControls {
  client: RawStompClientLike
  activate: ReturnType<typeof vi.fn<() => void>>
  deactivate: ReturnType<typeof vi.fn<() => void>>
  triggerConnect: () => void
  triggerClose: () => void
  triggerWebSocketError: (err: unknown) => void
  triggerStompError: (frame: unknown) => void
}

function createFakeRawClient(options: { autoConnect?: boolean } = {}): FakeRawClientControls {
  const { autoConnect = true } = options
  const activate = vi.fn<() => void>()
  const deactivate = vi.fn<() => void>()

  const client: RawStompClientLike = {
    connected: false,
    onConnect: undefined,
    onWebSocketError: undefined,
    onStompError: undefined,
    onWebSocketClose: undefined,
    activate() {
      activate()
      if (autoConnect) {
        this.connected = true
        this.onConnect?.({})
      }
    },
    deactivate() {
      deactivate()
      this.connected = false
    },
    subscribe() {
      return { unsubscribe() {} }
    },
    publish() {}
  }

  return {
    client,
    activate,
    deactivate,
    triggerConnect() {
      client.connected = true
      client.onConnect?.({})
    },
    triggerClose() {
      client.connected = false
      client.onWebSocketClose?.({})
    },
    triggerWebSocketError(err: unknown) {
      client.onWebSocketError?.(err)
    },
    triggerStompError(frame: unknown) {
      client.onStompError?.(frame)
    }
  }
}

describe('parseStompJsonBody', () => {
  it('parses valid JSON bodies', () => {
    expect(parseStompJsonBody<{ ok: boolean }>('{"ok":true}', '[Test] ', 'payload')).toEqual({ ok: true })
  })

  it('returns null and warns with the channel prefix on invalid JSON', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      expect(parseStompJsonBody('not-json', '[Channel] Failed: ', 'frame')).toBeNull()
      expect(warn).toHaveBeenCalledWith('[Channel] Failed: frame')
    } finally {
      warn.mockRestore()
    }
  })
})

describe('createManagedStompSocket', () => {
  it('deduplicates concurrent connect() calls, exposes getRawClient(), and supports method destructuring', async () => {
    const fake = createFakeRawClient({ autoConnect: false })
    const createClient = vi.fn<() => Promise<RawStompClientLike>>(async () => fake.client)
    const { connect, disconnect, isConnected, getRawClient } = createManagedStompSocket({
      createClient,
      channelLabel: 'Test'
    })

    expect(isConnected()).toBe(false)
    expect(getRawClient()).toBeNull()

    const p1 = connect()
    const p2 = connect()
    expect(p1).toBe(p2)

    await Promise.resolve()
    fake.triggerConnect()
    await p1

    expect(createClient).toHaveBeenCalledTimes(1)
    expect(isConnected()).toBe(true)
    expect(getRawClient()).toBe(fake.client)

    await disconnect()
    expect(isConnected()).toBe(false)
    expect(getRawClient()).toBeNull()
    expect(fake.deactivate).toHaveBeenCalledTimes(1)
  })

  it('cancels a pending async factory with AbortError and deactivates late-resolving clients without activating', async () => {
    const fake = createFakeRawClient({ autoConnect: false })
    let resolveFactory!: (client: RawStompClientLike) => void
    const socket = createManagedStompSocket({
      createClient: () => new Promise<RawStompClientLike>((resolve) => { resolveFactory = resolve }),
      channelLabel: 'Video'
    })

    const connecting = socket.connect()
    await socket.disconnect()
    resolveFactory(fake.client)

    await expect(connecting).rejects.toMatchObject({
      name: 'AbortError',
      message: 'Video connection cancelled'
    })
    expect(fake.activate).not.toHaveBeenCalled()
    expect(fake.deactivate).toHaveBeenCalledTimes(1)
    expect(socket.isConnected()).toBe(false)
    expect(socket.getRawClient()).toBeNull()
  })

  it('cancels an in-flight handshake after activate() with AbortError and ignores late onConnect', async () => {
    const fake = createFakeRawClient({ autoConnect: false })
    const socket = createManagedStompSocket({
      createClient: async () => fake.client,
      channelLabel: 'Message'
    })
    const ready = vi.fn<() => void>()
    socket.onReady(ready)

    const connecting = socket.connect()
    await Promise.resolve()
    expect(fake.activate).toHaveBeenCalledTimes(1)

    await socket.disconnect()
    await expect(connecting).rejects.toMatchObject({
      name: 'AbortError',
      message: 'Message connection cancelled'
    })

    fake.triggerConnect()
    expect(ready).not.toHaveBeenCalled()
    expect(socket.isConnected()).toBe(false)
  })

  it('preserves STOMP automatic retry loop when initial connect fails and reconnectDelay !== 0', async () => {
    const fake = createFakeRawClient({ autoConnect: false })
    const socket = createManagedStompSocket({
      createClient: async () => fake.client,
      reconnectDelay: 5000,
      channelLabel: 'Test'
    })
    const ready = vi.fn<() => void>()
    socket.onReady(ready)

    const connecting = socket.connect()
    await Promise.resolve()
    fake.triggerWebSocketError(new Error('network blip'))

    await expect(connecting).rejects.toThrow('network blip')
    expect(fake.deactivate).not.toHaveBeenCalled()
    expect(socket.getRawClient()).toBe(fake.client)

    // Simulated automatic STOMP reconnect succeeds later
    fake.triggerConnect()
    expect(ready).toHaveBeenCalledTimes(1)
    expect(socket.isConnected()).toBe(true)

    await socket.disconnect()
  })

  it('deactivates raw client when initial connect fails and reconnectDelay === 0', async () => {
    const fake = createFakeRawClient({ autoConnect: false })
    const socket = createManagedStompSocket({
      createClient: async () => fake.client,
      reconnectDelay: 0,
      channelLabel: 'Test'
    })

    const connecting = socket.connect()
    await Promise.resolve()
    fake.triggerStompError({ headers: { message: '  unauthorized  ' } })

    await expect(connecting).rejects.toThrow('unauthorized')
    expect(fake.deactivate).toHaveBeenCalledTimes(1)
    expect(socket.getRawClient()).toBeNull()
  })

  it('isolates throwing ready and close handlers when isolateHandlerErrors is enabled', async () => {
    const fake = createFakeRawClient({ autoConnect: true })
    const socket = createManagedStompSocket({
      createClient: async () => fake.client,
      channelLabel: 'Test',
      isolateHandlerErrors: true,
      notifyCloseOnDisconnect: true,
      clearHandlersOnDisconnect: false
    })

    const secondReady = vi.fn<() => void>()
    const secondClose = vi.fn<() => void>()
    socket.onReady(() => { throw new Error('ready boom') })
    socket.onReady(secondReady)
    socket.onClose(() => { throw new Error('close boom') })
    socket.onClose(secondClose)

    await socket.connect()
    expect(secondReady).toHaveBeenCalledTimes(1)

    // Immediate invocation on an already-connected socket is also isolated
    const stopImmediate = socket.onReady(() => { throw new Error('immediate boom') })
    expect(typeof stopImmediate).toBe('function')
    stopImmediate()

    fake.triggerClose()
    expect(secondClose).toHaveBeenCalledTimes(1)

    await socket.disconnect()
    expect(secondClose).toHaveBeenCalledTimes(2)
  })

  it('propagates handler errors and stops remaining handlers when isolateHandlerErrors is disabled', async () => {
    const fake = createFakeRawClient({ autoConnect: true })
    const socket = createManagedStompSocket({
      createClient: async () => fake.client,
      channelLabel: 'Test',
      isolateHandlerErrors: false
    })

    await socket.connect()
    const secondReady = vi.fn<() => void>()
    expect(() => socket.onReady(() => { throw new Error('unisolated') })).toThrow('unisolated')
    socket.onReady(secondReady)
    secondReady.mockClear()

    expect(() => fake.triggerConnect()).toThrow('unisolated')
    expect(secondReady).not.toHaveBeenCalled()
  })

  it('clears handlers without notifying closeHandlers when configured for message semantics', async () => {
    const fake1 = createFakeRawClient({ autoConnect: true })
    const fake2 = createFakeRawClient({ autoConnect: true })
    const createClient = vi.fn<() => Promise<RawStompClientLike>>()
      .mockResolvedValueOnce(fake1.client)
      .mockResolvedValueOnce(fake2.client)

    const client = createMessageSocketClient({ clientFactory: createClient })
    const ready = vi.fn<() => void>()
    const close = vi.fn<() => void>()
    client.onReady(() => { throw new Error('ready error') })
    client.onReady(ready)
    client.onClose(() => { throw new Error('close error') })
    client.onClose(close)

    await client.connect()
    expect(ready).toHaveBeenCalledTimes(1)

    fake1.triggerClose()
    expect(close).toHaveBeenCalledTimes(1)

    // disconnect() clears both handler sets and does NOT fire closeHandlers
    await client.disconnect()
    expect(close).toHaveBeenCalledTimes(1)

    await client.connect()
    expect(ready).toHaveBeenCalledTimes(1)
  })

  it('notifies closeHandlers without clearing handlers when configured for video semantics', async () => {
    const fake1 = createFakeRawClient({ autoConnect: true })
    const fake2 = createFakeRawClient({ autoConnect: true })
    const createClient = vi.fn<() => Promise<RawStompClientLike>>()
      .mockResolvedValueOnce(fake1.client)
      .mockResolvedValueOnce(fake2.client)

    const client = createVideoSocketClient({ clientFactory: createClient })
    const ready = vi.fn<() => void>()
    const close = vi.fn<() => void>()
    client.onReady(() => { throw new Error('ready error') })
    client.onReady(ready)
    client.onClose(() => { throw new Error('close error') })
    client.onClose(close)

    await client.connect()
    expect(ready).toHaveBeenCalledTimes(1)

    // disconnect() notifies closeHandlers and preserves registered handlers
    await client.disconnect()
    expect(close).toHaveBeenCalledTimes(1)

    await client.connect()
    expect(ready).toHaveBeenCalledTimes(2)
  })
})
