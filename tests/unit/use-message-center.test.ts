import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { setMockRoute } from '#imports'
import { useMessagesPage } from '../../app/composables/message/useMessagesPage'
import { httpFailure } from '../fixtures/api-problem'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { useMessageCenter } from '../../app/composables/message/useMessageCenter'
import type {
  ConversationReadReceipt,
  MessageSocketClient,
  MessageSocketSendPayload,
  MessageSocketSubscriptionHandle
} from '../../app/features/message/realtime/socket'
import {
  canRecallMessage,
  getMessageRecallDeadlineMs,
  MESSAGE_RECALL_WINDOW_MS,
  type ChatMessageDTO,
  type ConversationDTO,
  type MessageFetcher
} from '../../app/features/message/api/messages'
import type { ApiId } from '../../app/utils/id'

interface FakeSocket extends MessageSocketClient {
  emitMessage(msg: unknown): void
  emitRead(messageId: ApiId): void
  emitReadBulk(receipt: ConversationReadReceipt): void
  /** 模拟一次 STOMP 重连：重新触发 onReady handlers */
  fireReady(): void
  sent: MessageSocketSendPayload[]
  acks: string[]
}

function createFakeSocket(): FakeSocket {
  let messageHandler: ((msg: ChatMessageDTO) => void) | null = null
  let readHandler: ((id: string) => void) | null = null
  let readBulkHandler: ((receipt: ConversationReadReceipt) => void) | null = null
  const readyHandlers = new Set<() => void>()
  const sent: MessageSocketSendPayload[] = []
  const acks: string[] = []
  let connected = false

  const handle = (kind: 'msg' | 'read' | 'read-bulk'): MessageSocketSubscriptionHandle => ({
    unsubscribe: () => {
      if (kind === 'msg') messageHandler = null
      else if (kind === 'read') readHandler = null
      else readBulkHandler = null
    }
  })

  return {
    async connect() {
      connected = true
      for (const handler of readyHandlers) handler()
    },
    async disconnect() {
      connected = false
      messageHandler = null
      readHandler = null
      readBulkHandler = null
      readyHandlers.clear()
    },
    isConnected() { return connected },
    onClose() { return () => {} },
    onReady(handler) {
      readyHandlers.add(handler)
      // 真实实现里"已连接时立即触发一次"，这里照抄
      if (connected) {
        try { handler() } catch (_e) { /* ignore */ }
      }
      return () => { readyHandlers.delete(handler) }
    },
    subscribeMessages(h, confirmed) { messageHandler = h; confirmed?.(); return handle('msg') },
    subscribeRead(h) { readHandler = h; return handle('read') },
    subscribeReadBulk(h) { readBulkHandler = h; return handle('read-bulk') },
    sendMessage(payload) { sent.push(payload) },
    ack(id) { acks.push(String(id)) },
    emitMessage(msg) { messageHandler?.(msg as ChatMessageDTO) },
    emitRead(id) { readHandler?.(String(id)) },
    emitReadBulk(receipt) { readBulkHandler?.(receipt) },
    fireReady() {
      for (const h of Array.from(readyHandlers)) {
        try { h() } catch (_e) { /* ignore */ }
      }
    },
    sent,
    acks
  }
}

function setSession(token: string | null, userId = '10') {
  const session = useAuthSession() as unknown as {
    authToken: { value: string | null }
    currentUser: { value: unknown }
  }
  session.authToken.value = token
  session.currentUser.value = token
    ? { id: userId, nickname: 'me', email: '', avatarGradient: 'g', avatarUrl: '', username: 'me', role: 'USER' }
    : null
}

type ConversationFixtureOverrides = Omit<Partial<ConversationDTO>, 'otherUserId'> & { otherUserId?: ApiId }

function makeConversation(overrides: ConversationFixtureOverrides = {}): ConversationDTO {
  const { otherUserId, ...rest } = overrides
  return {
    otherUserId: String(otherUserId ?? 7),
    otherUserName: 'alice',
    otherUserAvatar: '',
    lastMessage: '前面留言',
    time: '2026-05-16T09:00:00',
    unreadCount: 0,
    ...rest
  }
}

type MessageFixtureOverrides = Omit<Partial<ChatMessageDTO>, 'id' | 'senderId' | 'receiverId'> & {
  id?: ApiId
  senderId?: ApiId
  receiverId?: ApiId
}

function makeMessage(overrides: MessageFixtureOverrides = {}): ChatMessageDTO {
  const { id, senderId, receiverId, ...rest } = overrides
  return {
    id: String(id ?? 100),
    senderId: String(senderId ?? 7),
    receiverId: String(receiverId ?? 10),
    content: '在吗？',
    type: 1,
    status: 1,
    createdAt: '2026-05-16T10:00:00',
    ...rest
  }
}

function fetcherForRoutes(routes: Record<string, unknown>): MessageFetcher {
  return vi.fn(async (url: string) => {
    if (url in routes) return routes[url] as never
    // Allow path prefix match for dynamic conversation routes
    for (const key of Object.keys(routes)) {
      if (url.startsWith(key)) return routes[key] as never
    }
    return { data: undefined } as never
  }) as unknown as MessageFetcher
}

describe('useMessageCenter', () => {
  it('loads conversation list and history independently when their responses overlap', async () => {
    setSession('tok')
    let finish!: (result: unknown) => void
    const history = new Promise((resolve) => { finish = resolve })
    const fetcher = vi.fn(async (url: string) => {
      if (url === '/api/v1/messages/history') return history
      if (url === '/api/v1/messages/conversations') return { data: [makeConversation({ otherUserId: '7' })] }
      return { data: { updated: 0 } }
    }) as unknown as MessageFetcher
    const center = useMessageCenter({ clientOverride: createFakeSocket(), fetcher })
    const opening = center.openConversation('7')
    await center.loadConversations()
    finish({ data: { list: [makeMessage({ id: '9007199254740993' })], hasMore: false } })
    await opening
    expect(center.activeMessages.value.map(message => message.id)).toEqual(['9007199254740993'])
    expect(center.activePending.value).toBe(false)
    expect(center.pending.value).toBe(false)
  })

  it('can retry a failed history request for the same conversation', async () => {
    setSession('tok')
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ data: { list: [makeMessage()], hasMore: false } })
      .mockResolvedValue({ data: { updated: 0 } })
    const center = useMessageCenter({ clientOverride: createFakeSocket(), fetcher })
    await center.openConversation('7')
    expect(center.activeError.value).toBeTruthy()
    await center.openConversation('7')
    expect(center.activeError.value).toBeNull()
    expect(center.activeMessages.value).toHaveLength(1)
  })

  it('uses the oldest persisted ID for history pagination while messages arrive, and retries without losing it', async () => {
    setSession('tok')
    let historyCalls = 0
    const fetcher = vi.fn(async (url: string) => {
      if (url !== '/api/v1/messages/history') return { data: { updated: 0 } }
      historyCalls += 1
      if (historyCalls === 2) throw new Error('offline')
      return { data: { list: historyCalls === 1
        ? [makeMessage({ id: '10' }), makeMessage({ id: '11' })]
        : [makeMessage({ id: '9' }), makeMessage({ id: '10' })], hasMore: historyCalls === 1 } }
    })
    const center = useMessageCenter({ clientOverride: createFakeSocket(), fetcher: fetcher as unknown as MessageFetcher })
    await center.openConversation('7')
    await center.loadEarlierMessages()
    expect(center.activeError.value).toBeTruthy()
    expect(center.activeHasMore.value).toBe(true)
    center.activeMessages.value.push(makeMessage({ id: '12' }))
    await center.loadEarlierMessages()
    const reads = fetcher.mock.calls.filter(([url]) => url === '/api/v1/messages/history') as unknown as [string, { query: Record<string, unknown> }][]
    expect(reads[1]![1].query.beforeId).toBe('10')
    expect(reads[2]![1].query.beforeId).toBe('10')
    expect(center.activeMessages.value.map(message => message.id)).toEqual(['9', '10', '11', '12'])
    expect(center.activeHasMore.value).toBe(false)
    expect(center.activeError.value).toBeNull()
  })

  it('loads older rows while the initial read acknowledgement is still in flight', async () => {
    setSession('tok')
    let finish!: (value: unknown) => void
    const receipt = new Promise((resolve) => { finish = resolve })
    const fetcher = vi.fn(async (url: string, options: { query?: { beforeId?: string } }) => {
      if (url.endsWith('/read')) return receipt
      const earlier = Boolean(options.query?.beforeId)
      return { data: { list: [makeMessage({ id: earlier ? 9 : 10 })], hasMore: !earlier } }
    })
    const center = useMessageCenter({ fetcher: fetcher as unknown as MessageFetcher, clientOverride: createFakeSocket() })
    const opening = center.openConversation('7')
    await flushPromises()
    await center.loadEarlierMessages()
    finish({ data: { updated: 1 } })
    await opening
    expect(center.activeMessages.value.map(row => row.id)).toEqual(['9', '10'])
    expect(center.activeHasMore.value).toBe(false)
  })

  it('reconciles stale unread counts after another tab has already acknowledged the conversation', async () => {
    setSession('tok')
    let unread = 3
    const fetcher = vi.fn(async (url: string) => {
      if (url.endsWith('/conversations')) return { data: [makeConversation({ unreadCount: unread })] }
      if (url.endsWith('/unread')) return { data: { total: unread + 2 } }
      if (url.endsWith('/history')) return { data: { list: [makeMessage({ id: 12 })], hasMore: false } }
      return { data: { updated: 0 } }
    })
    const center = useMessageCenter({ fetcher: fetcher as unknown as MessageFetcher, clientOverride: createFakeSocket() })
    await Promise.all([center.loadConversations(), center.refreshUnreadTotal()])
    unread = 0
    await center.openConversation('7')
    await vi.waitFor(() => expect(center.conversations.value[0]?.unreadCount).toBe(0))
    expect(center.unreadTotal.value).toBe(2)
  })

  it('drops earlier history after closing the conversation', async () => {
    setSession('tok')
    let finish!: (value: unknown) => void
    const old = new Promise((resolve) => { finish = resolve })
    let calls = 0
    const fetcher = vi.fn(async (url: string) => {
      if (url !== '/api/v1/messages/history') return { data: { updated: 0 } }
      return ++calls === 1 ? { data: { list: [makeMessage({ id: '10' })], hasMore: true } } : old
    }) as unknown as MessageFetcher
    const center = useMessageCenter({ clientOverride: createFakeSocket(), fetcher })
    await center.openConversation('7')
    const earlier = center.loadEarlierMessages()
    center.closeConversation()
    finish({ data: { list: [makeMessage({ id: '9' })], hasMore: false } })
    await earlier
    expect(center.activeMessages.value).toEqual([])
    expect(center.activeLoadingMore.value).toBe(false)
  })

  it('loads conversations beyond the first 100 without dropping the existing page', async () => {
    setSession('tok')
    const first = Array.from({ length: 100 }, (_, i) => makeConversation({ otherUserId: String(i + 100) }))
    const fetcher = vi.fn().mockResolvedValueOnce({ data: first })
      .mockResolvedValueOnce({ data: [makeConversation({ otherUserId: '999' })] })
    const center = useMessageCenter({ clientOverride: createFakeSocket(), fetcher })
    await center.loadConversations()
    expect(center.hasMoreConversations.value).toBe(true)
    await center.loadConversations(true)
    expect(center.conversations.value).toHaveLength(101)
    expect(center.hasMoreConversations.value).toBe(false)
    expect(fetcher.mock.calls[1]?.[1].query).toEqual({ page: 1, size: 100 })
  })
  beforeEach(() => {
    setActivePinia(createPinia())
    setSession(null)
    // 清空模块级状态：直接 clear 一次
    const center = useMessageCenter({ clientOverride: createFakeSocket() })
    center.clearMessageCenter()
  })

  afterEach(() => {
    setSession(null)
  })

  it('does not connect or fetch while signed out', async () => {
    const socket = createFakeSocket()
    const fetcher = fetcherForRoutes({})
    const center = useMessageCenter({ clientOverride: socket, fetcher })
    await center.ensureReady()
    expect(socket.isConnected()).toBe(false)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('loads the REST inbox while the first socket handshake is still pending', async () => {
    setSession('tok')
    const socket = createFakeSocket()
    let complete!: () => void
    socket.connect = () => new Promise<void>((resolve) => { complete = resolve })
    const center = useMessageCenter({ clientOverride: socket, fetcher: fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [makeConversation({ otherUserId: '7' })] },
      '/api/v1/messages/unread': { data: { total: 2 } }
    }) })
    await center.ensureReady()
    expect(center.conversations.value.map(item => item.otherUserId)).toEqual(['7'])
    expect(center.unreadTotal.value).toBe(2)
    expect(center.connected.value).toBe(false)
    complete()
  })

  it('connects, loads conversations and unread total once signed in', async () => {
    setSession('tok')
    const socket = createFakeSocket()
    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [makeConversation({ unreadCount: 2 })] },
      '/api/v1/messages/unread': { data: { total: 2 } }
    })
    const center = useMessageCenter({ clientOverride: socket, fetcher })

    await center.ensureReady()

    expect(socket.isConnected()).toBe(true)
    expect(center.conversations.value).toHaveLength(1)
    expect(center.unreadTotal.value).toBe(2)
    expect(center.hasUnread.value).toBe(true)
  })

  it('deduplicates readiness REST and socket startup across multiple consumers', async () => {
    setSession('tok')
    const socket = createFakeSocket()
    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [makeConversation()] },
      '/api/v1/messages/unread': { data: { total: 0 } }
    })
    const first = useMessageCenter({ clientOverride: socket, fetcher })
    const second = useMessageCenter()

    await Promise.all([first.ensureReady(), second.ensureReady()])

    const urls = (fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls.map(call => call[0])
    expect(urls.filter(url => url === '/api/v1/messages/conversations')).toHaveLength(1)
    expect(urls.filter(url => url === '/api/v1/messages/unread')).toHaveLength(1)
    expect(first.conversations.value).toBe(second.conversations.value)
    expect(first.initializedUserId.value).toBe('10')
  })

  it('resets old account state and ignores stale readiness responses after account switching', async () => {
    setSession('tok-a', '10')
    const socket = createFakeSocket()
    let resolveOld!: (value: unknown) => void
    const oldConversations = new Promise((resolve) => { resolveOld = resolve })
    const fetcher = vi.fn(async (url: string) => {
      if (url === '/api/v1/messages/conversations' && (useAuthSession().currentUser.value?.id === '10')) {
        return oldConversations as never
      }
      if (url === '/api/v1/messages/conversations') {
        return { data: [makeConversation({ otherUserId: 22, otherUserName: 'new-account' })] } as never
      }
      return { data: { total: 0 } } as never
    }) as unknown as MessageFetcher
    const center = useMessageCenter({ clientOverride: socket, fetcher })
    const oldReady = center.ensureReady()

    setSession('tok-b', '20')
    center.clearMessageCenter()
    await center.ensureReady()
    resolveOld({ data: [makeConversation({ otherUserId: 11, otherUserName: 'old-account' })] })
    await oldReady

    expect(center.initializedUserId.value).toBe('20')
    expect(center.conversations.value.map(c => c.otherUserName)).toEqual(['new-account'])
  })

  it('bumps unread count and total when an inbound message arrives outside the active window', async () => {
    setSession('tok')
    const socket = createFakeSocket()
    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [makeConversation({ otherUserId: 7, unreadCount: 0 })] },
      '/api/v1/messages/unread': { data: { total: 0 } }
    })
    const center = useMessageCenter({ clientOverride: socket, fetcher })

    await center.ensureReady()

    socket.emitMessage(makeMessage({ id: 200, senderId: 7, receiverId: 10, content: '新消息' }))

    const conv = center.conversations.value.find(c => c.otherUserId === '7')
    expect(conv?.unreadCount).toBe(1)
    expect(conv?.lastMessage).toBe('新消息')
    expect(center.unreadTotal.value).toBe(1)
  })

  it('does NOT bump unread when the active window is open on that conversation, and auto-acks', async () => {
    setSession('tok')
    const socket = createFakeSocket()
    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [makeConversation({ otherUserId: 7 })] },
      '/api/v1/messages/unread': { data: { total: 0 } },
      '/api/v1/messages/history': { data: { list: [], page: 0, size: 30, total: 0, hasMore: false } },
      '/api/v1/messages/conversations/7/read': { data: { updated: 0 } }
    })
    const center = useMessageCenter({ clientOverride: socket, fetcher })
    await center.ensureReady()
    await center.openConversation(7)

    socket.emitMessage(makeMessage({ id: 300, senderId: 7, receiverId: 10, content: '看到了吗' }))

    expect(center.activeMessages.value).toHaveLength(1)
    expect(center.activeMessages.value[0]?.id).toBe('300')
    expect(center.unreadTotal.value).toBe(0)
    expect(socket.acks).toEqual(['300'])
  })

  it('marks conversation read on open: clears its unreadCount and reduces unreadTotal', async () => {
    setSession('tok')
    const socket = createFakeSocket()
    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [makeConversation({ otherUserId: 7, unreadCount: 3 })] },
      '/api/v1/messages/unread': { data: { total: 3 } },
      '/api/v1/messages/history': { data: { list: [makeMessage({ id: 1 })], page: 0, size: 30, total: 1, hasMore: false } },
      '/api/v1/messages/conversations/7/read': { data: { updated: 3 } }
    })
    const center = useMessageCenter({ clientOverride: socket, fetcher })
    await center.ensureReady()

    expect(center.unreadTotal.value).toBe(3)
    await center.openConversation(7)

    const conv = center.conversations.value.find(c => c.otherUserId === '7')
    expect(conv?.unreadCount).toBe(0)
    expect(center.unreadTotal.value).toBe(0)
    expect(center.activeMessages.value).toHaveLength(1)
  })

  it('short-circuits openConversation when clicking the same conversation again, leaving messages intact', async () => {
    setSession('tok')
    const socket = createFakeSocket()
    let historyCalls = 0
    const fetcher: typeof fetcherForRoutes extends (...args: infer A) => infer R ? R : never = (async (url: string) => {
      if (url === '/api/v1/messages/conversations') {
        return { data: [makeConversation({ otherUserId: 7 })] }
      }
      if (url === '/api/v1/messages/unread') {
        return { data: { total: 0 } }
      }
      if (url === '/api/v1/messages/history') {
        historyCalls += 1
        return { data: {
          list: [
            makeMessage({ id: 1, content: 'a' }),
            makeMessage({ id: 2, content: 'b' })
          ],
          page: 0, size: 30, total: 2, hasMore: false
        } }
      }
      if (url === '/api/v1/messages/conversations/7/read') {
        return { data: { updated: 0 } }
      }
      return Promise.reject(httpFailure(404, 'api.not_found', 'not stubbed: ' + url))
    }) as never
    const center = useMessageCenter({ clientOverride: socket, fetcher })
    await center.ensureReady()
    await center.openConversation(7)

    expect(historyCalls).toBe(1)
    const before = center.activeMessages.value
    expect(before).toHaveLength(2)

    // 再次点击同一会话：openConversation 应当短路，不清空 activeMessages、不再发 history 请求
    await center.openConversation(7)

    expect(historyCalls).toBe(1)
    // 引用相等：根本没触发 ref 写入，避免 TransitionGroup 全员 leave 造成 UI 乱飘
    expect(center.activeMessages.value).toBe(before)
  })

  it('upgrades message status to READ when /user/exchange/amq.direct/read pushes the matching id', async () => {
    setSession('tok')
    const socket = createFakeSocket()
    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [makeConversation({ otherUserId: 7 })] },
      '/api/v1/messages/unread': { data: { total: 0 } },
      '/api/v1/messages/history': { data: { list: [makeMessage({ id: 555, senderId: 10, receiverId: 7, status: 1 })], page: 0, size: 30, total: 1, hasMore: false } },
      '/api/v1/messages/conversations/7/read': { data: { updated: 0 } }
    })
    const center = useMessageCenter({ clientOverride: socket, fetcher })
    await center.ensureReady()
    await center.openConversation(7)

    expect(center.activeMessages.value[0]?.status).toBe(1)
    socket.emitRead(555)
    expect(center.activeMessages.value[0]?.status).toBe(2)
  })

  it('upgrades all my-side messages to READ when /user/exchange/amq.direct/read-bulk pushes a read watermark', async () => {
    setSession('tok')
    const socket = createFakeSocket()
    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [makeConversation({ otherUserId: 7 })] },
      '/api/v1/messages/unread': { data: { total: 0 } },
      '/api/v1/messages/history': { data: {
        list: [
          makeMessage({ id: 101, senderId: 10, receiverId: 7, status: 1 }),
          makeMessage({ id: 102, senderId: 10, receiverId: 7, status: 1 }),
          makeMessage({ id: 103, senderId: 10, receiverId: 7, status: 1 })
        ],
        page: 0, size: 30, total: 3, hasMore: false
      } },
      '/api/v1/messages/conversations/7/read': { data: { updated: 0 } }
    })
    const center = useMessageCenter({ clientOverride: socket, fetcher })
    await center.ensureReady()
    await center.openConversation(7)

    expect(center.activeMessages.value.every(m => m.status === 1)).toBe(true)

    // 模拟对方在他那一端打开窗口 → 后端 markConversationAsRead → 推送 read-bulk
    socket.emitReadBulk({ readerId: '7', readThroughId: '103' })

    expect(center.activeMessages.value.map(m => m.status)).toEqual([2, 2, 2])
  })

  it('sendMessage shows an optimistic pending bubble immediately and replaces it with the server echo (bug #2 regression)', async () => {
    setSession('tok')
    const socket = createFakeSocket()
    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [makeConversation({ otherUserId: 7 })] },
      '/api/v1/messages/unread': { data: { total: 0 } },
      '/api/v1/messages/history': { data: { list: [], page: 0, size: 30, total: 0, hasMore: false } },
      '/api/v1/messages/conversations/7/read': { data: { updated: 0 } }
    })
    const center = useMessageCenter({ clientOverride: socket, fetcher })
    await center.ensureReady()
    await center.openConversation(7)

    center.sendMessage('你好')

    // 1) 立刻看到一条 pending 占位
    expect(center.activeMessages.value).toHaveLength(1)
    const placeholder = center.activeMessages.value[0]
    expect(placeholder?.pending).toBe(true)
    expect(placeholder?.content).toBe('你好')
    expect(placeholder?.id).toMatch(/^tmp-/)
    const clientId = placeholder?.clientId
    expect(typeof clientId).toBe('string')
    // 2) socket 已发出，clientId 透传
    expect(socket.sent).toEqual([{ receiverId: '7', content: '你好', clientId }])

    // 3) 服务端 echo 回来：clientId 命中，pending 替换成真实记录
    socket.emitMessage({
      id: 9001,
      senderId: 10,
      receiverId: 7,
      content: '你好',
      type: 1,
      status: 1,
      createdAt: '2026-05-16T10:00:00',
      clientId
    })

    expect(center.activeMessages.value).toHaveLength(1)
    expect(center.activeMessages.value[0]?.id).toBe('9001')
    expect(center.activeMessages.value[0]?.pending).toBeFalsy()
  })

  it('sendMessage delegates to socket with the active receiver id and a clientId', async () => {
    setSession('tok')
    const socket = createFakeSocket()
    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [makeConversation({ otherUserId: 7 })] },
      '/api/v1/messages/unread': { data: { total: 0 } },
      '/api/v1/messages/history': { data: { list: [], page: 0, size: 30, total: 0, hasMore: false } },
      '/api/v1/messages/conversations/7/read': { data: { updated: 0 } }
    })
    const center = useMessageCenter({ clientOverride: socket, fetcher })
    await center.ensureReady()
    await center.openConversation(7)

    center.sendMessage('  你好  ')

    expect(socket.sent).toHaveLength(1)
    expect(socket.sent[0]).toMatchObject({ receiverId: '7', content: '你好' })
    expect(typeof socket.sent[0]?.clientId).toBe('string')
  })

  it('re-attaches subscriptions on STOMP reconnect via onReady', async () => {
    setSession('tok')
    const socket = createFakeSocket()
    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [makeConversation({ otherUserId: 7 })] },
      '/api/v1/messages/unread': { data: { total: 0 } }
    })
    const center = useMessageCenter({ clientOverride: socket, fetcher })
    await center.ensureReady()

    // 第一次：订阅有效
    socket.emitMessage(makeMessage({ id: 1, senderId: 7, receiverId: 10, content: 'first' }))
    expect(center.conversations.value[0]?.lastMessage).toBe('first')

    // 模拟一次重连：fireReady 会让 useMessageCenter 重新挂订阅。
    // 这里 fake socket 的 subscribe 实现里上一次的 handler 会被覆盖，正符合"重新订阅"语义
    socket.fireReady()

    // 重连后再来一条消息，仍然能被路由到本端 state
    socket.emitMessage(makeMessage({ id: 2, senderId: 7, receiverId: 10, content: 'after-reconnect' }))
    expect(center.conversations.value[0]?.lastMessage).toBe('after-reconnect')
  })

  it('sendMessage throws when there is no active conversation', async () => {
    setSession('tok')
    const socket = createFakeSocket()
    const center = useMessageCenter({ clientOverride: socket })
    expect(() => center.sendMessage('hi')).toThrow('未选中会话')
  })

  it('clearMessageCenter resets state and disconnects socket', async () => {
    setSession('tok')
    const socket = createFakeSocket()
    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [makeConversation()] },
      '/api/v1/messages/unread': { data: { total: 5 } }
    })
    const center = useMessageCenter({ clientOverride: socket, fetcher })
    await center.ensureReady()

    center.clearMessageCenter()
    // disconnect 是异步的，但 connected ref 在调用瞬间就被翻成 false
    expect(center.connected.value).toBe(false)
    expect(center.unreadTotal.value).toBe(0)
    expect(center.conversations.value).toHaveLength(0)
  })

  it('seedConversation inserts a placeholder when the user is not in the list yet', async () => {
    setSession('tok')
    const socket = createFakeSocket()
    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [] },
      '/api/v1/messages/unread': { data: { total: 0 } }
    })
    const center = useMessageCenter({ clientOverride: socket, fetcher })
    await center.ensureReady()

    expect(center.conversations.value).toHaveLength(0)

    center.seedConversation(42, 'Alice')

    expect(center.conversations.value).toHaveLength(1)
    expect(center.conversations.value[0]).toMatchObject({
      otherUserId: '42',
      otherUserName: 'Alice',
      unreadCount: 0,
      lastMessage: ''
    })
  })

  it('seedConversation does not duplicate an existing conversation', async () => {
    setSession('tok')
    const socket = createFakeSocket()
    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [makeConversation({ otherUserId: 7, otherUserName: 'Bob', unreadCount: 3 })] },
      '/api/v1/messages/unread': { data: { total: 3 } }
    })
    const center = useMessageCenter({ clientOverride: socket, fetcher })
    await center.ensureReady()

    center.seedConversation(7, 'NewName')

    expect(center.conversations.value).toHaveLength(1)
    // 已存在的真实会话：已有名字（不是"用户 N"占位）就不应被覆盖；unreadCount 等其他字段保持原状
    expect(center.conversations.value[0]?.otherUserName).toBe('Bob')
    expect(center.conversations.value[0]?.unreadCount).toBe(3)
  })

  it('seedConversation upgrades a placeholder name when the new one is more useful', async () => {
    setSession('tok')
    const socket = createFakeSocket()
    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [] },
      '/api/v1/messages/unread': { data: { total: 0 } }
    })
    const center = useMessageCenter({ clientOverride: socket, fetcher })
    await center.ensureReady()

    center.seedConversation(99) // 第一次只有 id，名字默认"用户 99"
    expect(center.conversations.value[0]?.otherUserName).toBe('用户 99')

    center.seedConversation(99, 'Real Name') // 后续带过来真实名字应该接管
    expect(center.conversations.value[0]?.otherUserName).toBe('Real Name')
  })

  it('seedConversation replaces initial ?name= placeholder metadata when replacePlaceholder is set without overwriting real conversations', async () => {
    setSession('tok')
    const socket = createFakeSocket()
    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [makeConversation({ otherUserId: 7, otherUserName: 'Bob', unreadCount: 1 })] },
      '/api/v1/messages/unread': { data: { total: 1 } }
    })
    const center = useMessageCenter({ clientOverride: socket, fetcher })
    await center.ensureReady()

    center.seedConversation(99, 'Query Name', null)
    expect(center.conversations.value.find(c => c.otherUserId === '99')).toMatchObject({
      otherUserName: 'Query Name',
      otherUserAvatar: ''
    })

    center.seedConversation(99, 'Resolved Profile', 'https://cdn.example/99.png', { replacePlaceholder: true })
    expect(center.conversations.value.find(c => c.otherUserId === '99')).toMatchObject({
      otherUserName: 'Resolved Profile',
      otherUserAvatar: 'https://cdn.example/99.png'
    })

    // Existing real backend conversation keeps its server-provided display name.
    center.seedConversation(7, 'Query Override', 'https://cdn.example/7.png', { replacePlaceholder: true })
    expect(center.conversations.value.find(c => c.otherUserId === '7')).toMatchObject({
      otherUserName: 'Bob',
      otherUserAvatar: 'https://cdn.example/7.png'
    })
  })

  it('preserves the active deep-link placeholder when a concurrent loadConversations resolves (regression: ?with= deep-link bug)', async () => {
    // 复现真实事故：用户从作者卡片点"私信" → URL=/messages?with=1&name=User_Exist
    // 此时 messages.vue 的 watch(isAuthenticated, immediate:true) 已经触发了一条 loadConversations，
    // consumeWithQuery 在它之后 seedConversation(1, 'User_Exist') 并 openConversation(1)。
    // 紧接着第一条 loadConversations 的响应回来，会把整个 conversations 数组替换成后端列表（不含占位项）。
    // 修复点：loadConversations 必须把当前 active 的占位会话保留下来。
    setSession('tok')
    const socket = createFakeSocket()
    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [] },
      '/api/v1/messages/unread': { data: { total: 0 } },
      '/api/v1/messages/history': { data: { list: [], page: 0, size: 30, total: 0, hasMore: false } },
      '/api/v1/messages/conversations/1/read': { data: { updated: 0 } }
    })
    const center = useMessageCenter({ clientOverride: socket, fetcher })
    await center.ensureReady()

    // 模拟深链入口：seed 占位 → 立刻 open
    center.seedConversation(1, 'User_Exist')
    await center.openConversation(1)
    expect(center.activeOtherUserId.value).toBe('1')
    expect(center.conversations.value.find(c => c.otherUserId === '1')?.otherUserName).toBe('User_Exist')

    // 后端那条并发的 loadConversations 现在回来了——返回的是空列表（这俩用户从没聊过）
    await center.loadConversations()

    // 占位项必须保留，否则 activeConversation computed 找不到匹配，整个 chat 面板会被 v-if 隐藏
    const surviving = center.conversations.value.find(c => c.otherUserId === '1')
    expect(surviving).toBeDefined()
    expect(surviving?.otherUserName).toBe('User_Exist')
    expect(center.activeOtherUserId.value).toBe('1')
  })

  describe('delivery and reconnects', () => {
    beforeEach(() => {
      setSession('tok')
      setMockRoute({ path: '/messages', query: {} })
    })
    function inbox(socket = createFakeSocket()) {
      const history = [makeMessage({ id: 10 })]
      const fetcher = vi.fn(async (url: string) => {
        if (url.endsWith('/history')) return { data: { list: [...history], hasMore: false } }
        if (url.endsWith('/conversations')) return { data: [makeConversation()] }
        if (url.endsWith('/unread')) return { data: { total: 0 } }
        return { data: { updated: 0 } }
      })
      return { history, center: useMessageCenter({ clientOverride: socket, fetcher: fetcher as unknown as MessageFetcher }), socket }
    }
    it('does not acknowledge a private message after its page has been unmounted', async () => {
      const { center, socket } = inbox()
      let page!: ReturnType<typeof useMessagesPage>
      const view = mount(defineComponent({ setup() { page = useMessagesPage(); return () => null } }))
      await center.ensureReady()
      await page.selectConversation('7')
      await flushPromises()
      view.unmount()
      socket.emitMessage(makeMessage({ id: 12 }))
      expect(socket.acks).not.toContain('12')
      expect(center.conversations.value[0]?.unreadCount).toBe(1)
    })
    it('restores messages persisted during disconnection in the currently open conversation', async () => {
      const socket = createFakeSocket()
      let closed!: () => void
      socket.onClose = (fn) => { closed = fn; return () => {} }
      const { history, center } = inbox(socket)
      await center.ensureReady()
      await center.openConversation('7')
      closed()
      expect(center.connected.value).toBe(false)
      history.push(makeMessage({ id: 11 }))
      socket.fireReady()
      await flushPromises()
      expect(center.connected.value).toBe(true)
      expect(center.activeMessages.value.map(m => m.id)).toEqual(['10', '11'])
    })
    it('counts redelivery of one persisted message once while the inbox list is open', async () => {
      const { center, socket } = inbox()
      await center.ensureReady()
      const message = makeMessage({ id: 15 })
      socket.emitMessage(message)
      socket.emitMessage(message)
      expect(center.unreadTotal.value).toBe(1)
      expect(center.conversations.value[0]?.unreadCount).toBe(1)
    })
    it('can process later read receipts when one local send threw synchronously', async () => {
      const { center, socket, history } = inbox()
      history.push(makeMessage({ id: 11, senderId: 10, receiverId: 7 }))
      await center.ensureReady()
      await center.openConversation('7')
      socket.sendMessage = () => { throw Error('send unavailable') }
      expect(() => center.sendMessage('test')).toThrow()
      expect(() => socket.emitReadBulk({ readerId: '7', readThroughId: '11' })).not.toThrow()
      expect(center.activeMessages.value.find(m => m.id === '11')?.status).toBe(2)
    })
    it('leaves a recoverable send state when the server never confirms a private write', async () => {
      const { center } = inbox()
      let page!: ReturnType<typeof useMessagesPage>
      const view = mount(defineComponent({ setup() { page = useMessagesPage(); return () => null } }))
      await center.ensureReady()
      await page.selectConversation('7')
      await flushPromises()
      vi.useFakeTimers()
      try {
        page.draft.value = 'hello'
        page.onSubmit(new Event('submit'))
        await vi.advanceTimersByTimeAsync(120000)
        const sent = center.activeMessages.value.find(m => m.content === 'hello')
        expect(sent?.unconfirmed).toBe(true)
        expect(sent?.pending).toBe(false)
        if (!sent) throw new Error('Missing unconfirmed message')
        center.retryMessage(sent)
        expect(center.activeMessages.value.find(m => m.clientId === sent.clientId)?.pending).toBe(true)
      } finally { view.unmount(); vi.useRealTimers() }
    })
  })

  describe('DM images, 2-minute recall, and conversation hiding', () => {
    it('evaluates canRecallMessage strictly for own persisted non-recalled messages within 120 seconds', () => {
      const baseMs = Date.parse('2026-05-16T10:01:00Z')
      const base = makeMessage({
        id: '500',
        senderId: '10',
        receiverId: '7',
        createdAt: '2026-05-16T10:00:00Z',
        status: 1
      })
      expect(canRecallMessage(base, '10', baseMs)).toBe(true)
      // Exactly 120 seconds is still eligible; 120.001s is expired
      expect(canRecallMessage(base, '10', Date.parse('2026-05-16T10:02:00Z'))).toBe(true)
      expect(canRecallMessage(base, '10', Date.parse('2026-05-16T10:02:00.001Z'))).toBe(false)
      // Peer's message, pending/tmp, failed, or already recalled are not recallable
      expect(canRecallMessage(base, '7', baseMs)).toBe(false)
      expect(canRecallMessage({ ...base, id: 'tmp-abc', pending: true }, '10', baseMs)).toBe(false)
      expect(canRecallMessage({ ...base, status: -1 }, '10', baseMs)).toBe(false)
      expect(canRecallMessage({ ...base, recalledAt: '2026-05-16T10:00:30Z' }, '10', baseMs)).toBe(false)

      // getMessageRecallDeadlineMs returns exact createdAt + 120s for eligible messages and null otherwise
      expect(getMessageRecallDeadlineMs(base, '10')).toBe(Date.parse(base.createdAt) + MESSAGE_RECALL_WINDOW_MS)
      expect(getMessageRecallDeadlineMs(base, '7')).toBeNull()
      expect(getMessageRecallDeadlineMs(base, null)).toBeNull()
      expect(getMessageRecallDeadlineMs({ ...base, id: 'tmp-abc', pending: true }, '10')).toBeNull()
      expect(getMessageRecallDeadlineMs({ ...base, unconfirmed: true }, '10')).toBeNull()
      expect(getMessageRecallDeadlineMs({ ...base, status: -1 }, '10')).toBeNull()
      expect(getMessageRecallDeadlineMs({ ...base, recalledAt: '2026-05-16T10:00:30Z' }, '10')).toBeNull()
      expect(getMessageRecallDeadlineMs({ ...base, createdAt: 'not-a-date' }, '10')).toBeNull()
    })

    it('sends image-only and image+caption messages with mediaAssetId and formats conversation previews', async () => {
      setSession('tok')
      const socket = createFakeSocket()
      const fetcher = fetcherForRoutes({
        '/api/v1/messages/conversations': { data: [makeConversation({ otherUserId: 7 })] },
        '/api/v1/messages/unread': { data: { total: 0 } },
        '/api/v1/messages/history': { data: { list: [], page: 0, size: 30, total: 0, hasMore: false } },
        '/api/v1/messages/conversations/7/read': { data: { updated: 0 } }
      })
      const center = useMessageCenter({ clientOverride: socket, fetcher })
      await center.ensureReady()
      await center.openConversation(7)

      center.sendMessage('', { mediaAssetId: '9001' })
      expect(center.activeMessages.value).toHaveLength(1)
      expect(center.activeMessages.value[0]).toMatchObject({
        type: 2,
        content: '',
        mediaAssetId: '9001',
        pending: true
      })
      expect(socket.sent[0]).toMatchObject({ receiverId: '7', content: '', mediaAssetId: '9001' })
      expect(center.conversations.value[0]?.lastMessage).toBe('[图片]')

      center.sendMessage('订单截图', { mediaAssetId: '9002' })
      expect(socket.sent[1]).toMatchObject({ receiverId: '7', content: '订单截图', mediaAssetId: '9002' })
      expect(center.conversations.value[0]?.lastMessage).toBe('[图片] 订单截图')
    })

    it('recalls a message via REST and updates activeMessages and conversation preview immediately', async () => {
      setSession('tok', '10')
      const socket = createFakeSocket()
      const recalledDto = makeMessage({
        id: '801',
        senderId: '10',
        receiverId: '7',
        content: '',
        type: 2,
        mediaAssetId: null,
        recalledAt: '2026-05-16T10:00:45Z'
      })
      const fetcher = vi.fn(async (url: string, opts?: { method?: string }) => {
        if (url === '/api/v1/messages/conversations') {
          return { data: [makeConversation({ otherUserId: 7, lastMessage: '[图片]', lastMessageId: '801' })] }
        }
        if (url === '/api/v1/messages/unread') return { data: { total: 0 } }
        if (url === '/api/v1/messages/history') {
          return {
            data: {
              list: [makeMessage({ id: '801', senderId: '10', receiverId: '7', content: '错图', type: 2, mediaAssetId: '777' })],
              page: 0,
              size: 30,
              total: 1,
              hasMore: false
            }
          }
        }
        if (url === '/api/v1/messages/801/recall' && opts?.method === 'POST') {
          return { data: recalledDto }
        }
        return { data: { updated: 0 } }
      }) as unknown as MessageFetcher

      const center = useMessageCenter({ clientOverride: socket, fetcher })
      await center.ensureReady()
      await center.openConversation(7)

      await center.recallMessage('801')

      expect(fetcher).toHaveBeenCalledWith(
        '/api/v1/messages/801/recall',
        expect.objectContaining({ method: 'POST' })
      )
      expect(center.activeMessages.value[0]).toMatchObject({
        id: '801',
        content: '',
        mediaAssetId: null,
        recalledAt: '2026-05-16T10:00:45Z'
      })
      expect(center.conversations.value[0]?.lastMessage).toBe('你撤回了一条消息')
    })

    it('handles realtime PRIVATE_MESSAGE_RECALLED on /messages even for a freshly delivered message in recentDeliveries', async () => {
      setSession('tok', '10')
      const socket = createFakeSocket()
      const fetcher = fetcherForRoutes({
        '/api/v1/messages/conversations': { data: [makeConversation({ otherUserId: 7 })] },
        '/api/v1/messages/unread': { data: { total: 0 } },
        '/api/v1/messages/history': { data: { list: [], page: 0, size: 30, total: 0, hasMore: false } },
        '/api/v1/messages/conversations/7/read': { data: { updated: 0 } }
      })
      const center = useMessageCenter({ clientOverride: socket, fetcher })
      await center.ensureReady()
      await center.openConversation(7)

      // 1) Receiver gets a fresh image message from peer 7
      socket.emitMessage(makeMessage({
        id: '950',
        senderId: '7',
        receiverId: '10',
        content: '刚发错了',
        type: 2,
        mediaAssetId: '333'
      }))
      expect(center.activeMessages.value).toHaveLength(1)
      expect(center.activeMessages.value[0]?.mediaAssetId).toBe('333')
      expect(center.conversations.value[0]?.lastMessage).toBe('[图片] 刚发错了')

      const ackCountBefore = socket.acks.length

      // 2) Peer 7 recalls message 950; backend pushes PrivateMessagePayload with recalledAt set
      socket.emitMessage(makeMessage({
        id: '950',
        senderId: '7',
        receiverId: '10',
        content: '',
        type: 2,
        mediaAssetId: null,
        recalledAt: '2026-05-16T10:01:00Z'
      }))

      expect(center.activeMessages.value).toHaveLength(1)
      expect(center.activeMessages.value[0]).toMatchObject({
        id: '950',
        content: '',
        mediaAssetId: null,
        recalledAt: '2026-05-16T10:01:00Z'
      })
      expect(center.conversations.value[0]?.lastMessage).toBe('对方撤回了一条消息')
      expect(center.unreadTotal.value).toBe(0)
      expect(socket.acks).toHaveLength(ackCountBefore)
    })

    it('hides a conversation via DELETE, removes it from the list, deducts unreadTotal, and clears active selection', async () => {
      setSession('tok', '10')
      const socket = createFakeSocket()
      const fetcher = vi.fn(async (url: string, opts?: { method?: string }) => {
        if (url === '/api/v1/messages/conversations') {
          return {
            data: [
              makeConversation({ otherUserId: 7, otherUserName: 'Alice', unreadCount: 2 }),
              makeConversation({ otherUserId: 8, otherUserName: 'Bob', unreadCount: 1 })
            ]
          }
        }
        if (url === '/api/v1/messages/unread') return { data: { total: 3 } }
        if (url === '/api/v1/messages/history') {
          return { data: { list: [makeMessage({ id: '1' })], page: 0, size: 30, total: 1, hasMore: false } }
        }
        if (url === '/api/v1/messages/conversations/7/read') return { data: { updated: 0 } }
        if (url === '/api/v1/messages/conversations/7' && opts?.method === 'DELETE') {
          return undefined
        }
        return { data: undefined }
      }) as unknown as MessageFetcher

      const center = useMessageCenter({ clientOverride: socket, fetcher })
      await center.ensureReady()
      await center.openConversation(7)
      expect(center.activeOtherUserId.value).toBe('7')

      await center.hideConversation(7)

      expect(fetcher).toHaveBeenCalledWith(
        '/api/v1/messages/conversations/7',
        expect.objectContaining({ method: 'DELETE' })
      )
      expect(center.conversations.value.map(c => c.otherUserId)).toEqual(['8'])
      expect(center.unreadTotal.value).toBe(1)
      expect(center.activeOtherUserId.value).toBeNull()
      expect(center.activeMessages.value).toEqual([])
    })
  })
})
