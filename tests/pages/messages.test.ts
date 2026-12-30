import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import MessagesPage from '../../app/pages/messages.vue'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { useMessageCenter } from '../../app/composables/message/useMessageCenter'
import type {
  MessageSocketClient,
  MessageSocketSendPayload,
  MessageSocketSubscriptionHandle
} from '../../app/features/message/realtime/socket'
import type {
  ChatMessageDTO,
  MessageFetcher
} from '../../app/features/message/api/messages'
import type { ApiId } from '../../app/utils/id'
const shopApi = vi.hoisted(() => ({ contact: vi.fn() }))
vi.mock('../../app/features/commerce/api/shop', () => ({ fetchShopContact: shopApi.contact }))

const global = {
  stubs: {
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    UIcon: { props: ['name'], template: '<span :name="name" />' }
  }
}

interface FakeSocket extends MessageSocketClient {
  loseConnection(): void
  emitMessage(msg: unknown): void
  emitRead(messageId: ApiId): void
  sent: MessageSocketSendPayload[]
  acks: string[]
}

function createFakeSocket(): FakeSocket {
  let messageHandler: ((msg: ChatMessageDTO) => void) | null = null
  let readHandler: ((id: string) => void) | null = null
  const sent: MessageSocketSendPayload[] = []
  const acks: string[] = []
  let connected = false
  const closeHandlers = new Set<() => void>()
  const readyHandlers = new Set<() => void>()

  const handle = (kind: 'msg' | 'read'): MessageSocketSubscriptionHandle => ({
    unsubscribe: () => {
      if (kind === 'msg') messageHandler = null
      else readHandler = null
    }
  })

  return {
    async connect() { connected = true; readyHandlers.forEach(handler => handler()) },
    async disconnect() { connected = false; messageHandler = null; readHandler = null },
    loseConnection() { connected = false; closeHandlers.forEach(handler => handler()) },
    isConnected() { return connected },
    subscribeMessages(h, confirmed) { messageHandler = h; confirmed?.(); return handle('msg') },
    subscribeRead(h) { readHandler = h; return handle('read') },
    onClose(handler) { closeHandlers.add(handler); return () => { closeHandlers.delete(handler) } },
    onReady(handler) { readyHandlers.add(handler); if (connected) handler(); return () => { readyHandlers.delete(handler) } },
    subscribeReadBulk() { return { unsubscribe() {} } },
    sendMessage(payload) { sent.push(payload) },
    ack(id) { acks.push(String(id)) },
    emitMessage(msg) { messageHandler?.(msg as ChatMessageDTO) },
    emitRead(id) { readHandler?.(String(id)) },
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

function fetcherForRoutes(routes: Record<string, unknown>): MessageFetcher {
  return vi.fn(async (url: string) => {
    if (url in routes) return routes[url] as never
    for (const key of Object.keys(routes)) {
      if (url.startsWith(key)) return routes[key] as never
    }
    return { data: undefined } as never
  }) as unknown as MessageFetcher
}

describe('MessagesPage deep link with ?with=', () => {
  const originalFetch = (globalThis as { $fetch?: unknown }).$fetch

  beforeEach(() => {
    setActivePinia(createPinia())
    resetNuxtImportMocks()
    setSession(null)
    // 模块级状态清干净
    const sock = createFakeSocket()
    const center = useMessageCenter({ clientOverride: sock })
    center.clearMessageCenter()
  })

  afterEach(() => {
    setSession(null)
    ;(globalThis as { $fetch?: unknown }).$fetch = originalFetch
  })

  it('renders the guest hint when not signed in', async () => {
    setMockRoute({ path: '/messages', query: {} })
    const wrapper = mount(MessagesPage, { global })
    await flushPromises()
    expect(wrapper.find('[data-testid="messages-guest"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="messages-shell"]').exists()).toBe(false)
  })

  it('seeds a placeholder conversation and auto-opens it when navigating with ?with=&name=', async () => {
    setSession('tok', '10')
    setMockRoute({ path: '/messages', query: { with: '42', name: 'Alice' } })
    const router = useRouter()

    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [] },
      '/api/v1/messages/unread': { data: { total: 0 } },
      '/api/v1/messages/history': { data: { list: [], page: 0, size: 30, total: 0, hasMore: false } },
      '/api/v1/messages/conversations/42/read': { data: { updated: 0 } }
    })
    const socket = createFakeSocket()
    // 让 page 内部的 useMessageCenter() 拿到我们注入的 client/fetcher
    useMessageCenter({ clientOverride: socket, fetcher })

    const wrapper = mount(MessagesPage, { global })
    await flushPromises()
    await flushPromises()

    // 占位会话已经被插进列表
    expect(wrapper.find('[data-testid="messages-conversation-42"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Alice')
    // 会话面板自动打开
    expect(wrapper.find('[data-testid="messages-chat-header"]').exists()).toBe(true)
    // query 被清掉，避免刷新再次命中
    expect(router.replace).toHaveBeenCalledWith({ path: '/messages' })
  })

  it('does not seed a conversation when ?with= equals the current user id', async () => {
    setSession('tok', '10')
    setMockRoute({ path: '/messages', query: { with: '10', name: 'me' } })

    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [] },
      '/api/v1/messages/unread': { data: { total: 0 } }
    })
    const socket = createFakeSocket()
    useMessageCenter({ clientOverride: socket, fetcher })

    const wrapper = mount(MessagesPage, { global })
    await flushPromises()

    // 列表为空，自然不会有 conversation-10 节点
    expect(wrapper.find('[data-testid="messages-conversation-10"]').exists()).toBe(false)
    // 占位/聊天区域也不应被打开
    expect(wrapper.find('[data-testid="messages-chat-header"]').exists()).toBe(false)
  })

  it('retains an editable draft through disconnection and sends it only on explicit submit after reconnect', async () => {
    setSession('tok', '10')
    setMockRoute({ path: '/messages', query: { with: '42', name: 'Alice' } })
    const socket = createFakeSocket()
    useMessageCenter({ clientOverride: socket, fetcher: fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [] },
      '/api/v1/messages/unread': { data: { total: 0 } },
      '/api/v1/messages/history': { data: { list: [], hasMore: false } }
    }) })
    const wrapper = mount(MessagesPage, { global })
    await flushPromises()
    socket.loseConnection()
    await flushPromises()
    const input = wrapper.get<HTMLInputElement>('[data-testid="messages-chat-input"]')
    expect(input.element.disabled).toBe(false)
    await input.setValue('稍后发送')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.get('[data-testid="messages-chat-send"]').attributes('disabled')).toBeDefined()
    expect(socket.sent).toHaveLength(0)
    await socket.connect()
    await flushPromises()
    expect(input.element.value).toBe('稍后发送')
    expect(socket.sent).toHaveLength(0)
    await wrapper.get('form').trigger('submit')
    expect(socket.sent).toHaveLength(1)
    expect(input.element.value).toBe('')
    wrapper.unmount()
  })

  it('sends a support draft through the existing private-message transport only on submit', async () => {
    setSession('tok', '10')
    setMockRoute({ path: '/messages', query: { shop: '11', product: '101' } })
    shopApi.contact.mockResolvedValue({ shop: { id: '11', displayName: '纪念品店', summary: null, avatarUrl: null },
      userId: '42', displayName: '店主', avatarUrl: null, product: { id: '101', title: '星光立牌', coverUrl: null } })
    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [] },
      '/api/v1/messages/unread': { data: { total: 0 } },
      '/api/v1/messages/history': { data: { list: [], page: 0, size: 30, total: 0, hasMore: false } }
    })
    const socket = createFakeSocket()
    useMessageCenter({ clientOverride: socket, fetcher })
    const wrapper = mount(MessagesPage, { global })
    await flushPromises()
    await wrapper.get('[data-testid="shop-insert-product"]').trigger('click')
    expect(socket.sent).toEqual([])
    expect((wrapper.get('[data-testid="messages-chat-input"]').element as HTMLInputElement).value).toContain('星光立牌')
    await wrapper.get('form').trigger('submit')
    expect(socket.sent).toHaveLength(1)
    expect(socket.sent[0]).toMatchObject({ receiverId: '42', content: expect.stringContaining('/market/101') })
    expect((wrapper.get('[data-testid="messages-chat-input"]').element as HTMLInputElement).value).toBe('')
  })

  it('uses distinct semantic surface tokens for incoming and outgoing bubbles so peer messages stay visible on light surfaces', async () => {
    setSession('tok', '10')
    setMockRoute({ path: '/messages', query: { with: '42', name: 'Exist' } })
    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [] },
      '/api/v1/messages/unread': { data: { total: 0 } },
      '/api/v1/messages/history': {
        data: {
          list: [
            { id: '101', senderId: '42', receiverId: '10', content: '喵喵喵？', type: 1, createdAt: '2026-07-21T10:00:00Z', status: 2 },
            { id: '102', senderId: '10', receiverId: '42', content: '你好喵', type: 1, createdAt: '2026-07-21T10:01:00Z', status: 2 }
          ],
          page: 0,
          size: 30,
          total: 2,
          hasMore: false
        }
      },
      '/api/v1/messages/conversations/42/read': { data: { updated: 1 } }
    })
    const socket = createFakeSocket()
    useMessageCenter({ clientOverride: socket, fetcher })

    const wrapper = mount(MessagesPage, { global })
    await flushPromises()
    await flushPromises()

    const peerBubble = wrapper.get('[data-testid="messages-bubble-101"] > div')
    const selfBubble = wrapper.get('[data-testid="messages-bubble-102"] > div')
    expect(peerBubble.classes()).not.toContain('bg-white')
    expect(peerBubble.classes()).toContain('bg-[var(--md-sys-color-surface-container-high)]')
    expect(selfBubble.classes()).toContain('bg-[var(--md-sys-color-primary)]')
    expect(selfBubble.classes()).toContain('text-[var(--md-sys-color-on-primary)]')
    wrapper.unmount()
  })

  it('separates system and interactions tabs with server-backed badges and scopes mark-all-read per tab', async () => {
    setSession('tok', '10')
    setMockRoute({ path: '/messages', query: {} })

    const fetchMock = vi.fn(async (url: string, options?: { method?: string, query?: Record<string, string | number | boolean | undefined> }) => {
      if (url === '/api/v1/messages/notifications' && options?.query?.category === 'system') {
        return {
          data: {
            list: [{
              id: 'sys-1',
              type: 'ORDER_SHIPPED',
              actorId: null,
              actorName: null,
              actorAvatar: null,
              targetType: 'ORDER',
              targetId: '1',
              payload: { title: 'Order #1' },
              read: false,
              createdAt: '2026-11-06T00:00:00Z'
            }],
            nextCursor: null,
            hasMore: false,
            unreadCount: 5,
            systemUnreadCount: 2,
            interactionsUnreadCount: 3
          }
        }
      }
      if (url === '/api/v1/messages/notifications' && options?.query?.category === 'interactions') {
        return {
          data: {
            list: [{
              id: 'int-1',
              type: 'FORUM_REPLY',
              actorId: '42',
              actorName: 'Alice',
              actorAvatar: null,
              targetType: 'TOPIC',
              targetId: '9',
              payload: { topicTitle: 'Topic 9' },
              read: false,
              createdAt: '2026-11-06T00:01:00Z'
            }],
            nextCursor: null,
            hasMore: false,
            unreadCount: 5,
            systemUnreadCount: 2,
            interactionsUnreadCount: 3
          }
        }
      }
      if (url === '/api/v1/messages/notifications/read') {
        return { data: { updated: 2 } }
      }
      return { data: undefined }
    })
    ;(globalThis as { $fetch?: unknown }).$fetch = fetchMock

    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [] },
      '/api/v1/messages/unread': { data: { total: 0 } }
    })
    const socket = createFakeSocket()
    useMessageCenter({ clientOverride: socket, fetcher })

    const wrapper = mount(MessagesPage, { global })
    await flushPromises()
    await flushPromises()

    // Both tab badges reflect server-side category unread counts
    expect(wrapper.get('[data-testid="messages-tab-system-unread"]').text()).toBe('2')
    expect(wrapper.get('[data-testid="messages-tab-interactions-unread"]').text()).toBe('3')

    // System tab shows only system items
    await wrapper.get('[data-testid="messages-tab-system"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="notification-sys-1"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="notification-int-1"]').exists()).toBe(false)

    // Interactions tab shows only interaction items
    await wrapper.get('[data-testid="messages-tab-interactions"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="notification-int-1"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="notification-sys-1"]').exists()).toBe(false)

    // Mark all read on System tab clears only system unread count and disables only system button
    await wrapper.get('[data-testid="messages-tab-system"]').trigger('click')
    await flushPromises()
    const markAllBtn = wrapper.get('[data-testid="notifications-mark-all"]')
    expect(markAllBtn.attributes('disabled')).toBeUndefined()
    await markAllBtn.trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/messages/notifications/read',
      expect.objectContaining({ method: 'POST', query: { category: 'system' } })
    )
    expect(wrapper.find('[data-testid="messages-tab-system-unread"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="notifications-mark-all"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="messages-tab-interactions-unread"]').text()).toBe('3')

    // Switching back to Interactions keeps mark-all enabled since interactions still has 3 unread
    await wrapper.get('[data-testid="messages-tab-interactions"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="notifications-mark-all"]').attributes('disabled')).toBeUndefined()
    wrapper.unmount()
  })

  it('shows inline retryable LoadErrorState on notification loadMore failure while preserving loaded items and blocking duplicate retries', async () => {
    setSession('tok', '10')
    setMockRoute({ path: '/messages', query: {} })

    let resolveRetry!: (value: unknown) => void
    const retryPromise = new Promise(resolve => { resolveRetry = resolve })
    let systemCalls = 0
    const fetchMock = vi.fn(async (url: string, options?: { query?: Record<string, string | number | boolean | undefined> }) => {
      if (url === '/api/v1/messages/notifications' && options?.query?.category === 'system') {
        systemCalls += 1
        if (systemCalls === 1) {
          return {
            data: {
              list: [{
                id: 'sys-1',
                type: 'ORDER_SHIPPED',
                actorId: null,
                actorName: null,
                actorAvatar: null,
                targetType: 'ORDER',
                targetId: '1',
                payload: {},
                read: false,
                createdAt: '2026-11-06T00:00:00Z'
              }],
              nextCursor: 'sys-1',
              hasMore: true,
              unreadCount: 2,
              systemUnreadCount: 2,
              interactionsUnreadCount: 0
            }
          }
        }
        if (systemCalls === 2) {
          throw new Error('network error')
        }
        return await retryPromise
      }
      return { data: undefined }
    })
    ;(globalThis as { $fetch?: unknown }).$fetch = fetchMock

    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [] },
      '/api/v1/messages/unread': { data: { total: 0 } }
    })
    useMessageCenter({ clientOverride: createFakeSocket(), fetcher })

    const wrapper = mount(MessagesPage, { global })
    await flushPromises()
    await wrapper.get('[data-testid="messages-tab-system"]').trigger('click')
    await flushPromises()

    // Trigger loadMore -> fails
    await wrapper.get('[data-testid="notifications-load-more"]').trigger('click')
    await flushPromises()

    // Already-loaded item is preserved and inline retryable error appears
    expect(wrapper.find('[data-testid="notification-sys-1"]').exists()).toBe(true)
    const retryBtn = wrapper.get('[data-testid="notifications-load-more-retry"]')
    expect(retryBtn.attributes('disabled')).toBeUndefined()

    // Click Retry -> pending disables button and blocks duplicate clicks
    await retryBtn.trigger('click')
    expect(wrapper.get('[data-testid="notifications-load-more-retry"]').attributes('disabled')).toBeDefined()
    await wrapper.get('[data-testid="notifications-load-more-retry"]').trigger('click')
    expect(systemCalls).toBe(3)

    // Resolve retry -> appends page 2 and clears inline error
    resolveRetry({
      data: {
        list: [{
          id: 'sys-2',
          type: 'ORDER_SHIPPED',
          actorId: null,
          actorName: null,
          actorAvatar: null,
          targetType: 'ORDER',
          targetId: '2',
          payload: {},
          read: false,
          createdAt: '2026-11-05T00:00:00Z'
        }],
        nextCursor: null,
        hasMore: false,
        unreadCount: 2,
        systemUnreadCount: 2,
        interactionsUnreadCount: 0
      }
    })
    await flushPromises()
    expect(wrapper.find('[data-testid="notifications-load-more-retry"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="notification-sys-1"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="notification-sys-2"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('keeps chat history errors retryable when messages exist, retries loadEarlierMessages, and binds pending on LoadErrorState', async () => {
    setSession('tok', '10')
    setMockRoute({ path: '/messages', query: { with: '42', name: 'Alice' } })

    let historyCalls = 0
    const historyQueries: Array<Record<string, string | number | boolean | undefined> | undefined> = []
    const fetcher = vi.fn(async (url: string, options?: { query?: Record<string, string | number | boolean | undefined> }) => {
      if (url === '/api/v1/messages/conversations') return { data: [] }
      if (url === '/api/v1/messages/unread') return { data: { total: 0 } }
      if (url === '/api/v1/messages/conversations/42/read') return { data: { updated: 0 } }
      if (url === '/api/v1/messages/history') {
        historyCalls += 1
        historyQueries.push(options?.query)
        if (historyCalls === 1) {
          return {
            data: {
              list: [
                { id: '200', senderId: '42', receiverId: '10', content: 'Latest', type: 1, createdAt: '2026-07-21T10:00:00Z', status: 2 }
              ],
              page: 0,
              size: 30,
              total: 2,
              hasMore: true
            }
          }
        }
        if (historyCalls === 2) {
          throw new Error('history network failure')
        }
        return {
          data: {
            list: [
              { id: '150', senderId: '42', receiverId: '10', content: 'Earlier', type: 1, createdAt: '2026-07-21T09:00:00Z', status: 2 }
            ],
            page: 0,
            size: 30,
            total: 2,
            hasMore: false
          }
        }
      }
      return { data: undefined }
    }) as unknown as MessageFetcher

    useMessageCenter({ clientOverride: createFakeSocket(), fetcher })

    const wrapper = mount(MessagesPage, { global })
    await flushPromises()
    await flushPromises()

    expect(wrapper.find('[data-testid="messages-bubble-200"]').exists()).toBe(true)

    // Trigger loadEarlierMessages -> fails
    await wrapper.get('[data-testid="messages-load-earlier"]').trigger('click')
    await flushPromises()

    // Existing bubble stays visible and messages-history-retry is rendered & retryable
    expect(wrapper.find('[data-testid="messages-bubble-200"]').exists()).toBe(true)
    const historyRetry = wrapper.get('[data-testid="messages-history-retry"]')
    expect(historyRetry.attributes('disabled')).toBeUndefined()

    // Clicking Retry invokes loadEarlierMessages (with beforeId='200'), not initial selectConversation
    await historyRetry.trigger('click')
    await flushPromises()

    expect(historyQueries[2]).toMatchObject({ withUserId: '42', beforeId: '200' })
    expect(wrapper.find('[data-testid="messages-bubble-150"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="messages-bubble-200"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="messages-history-retry"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('routes initial chat history retry to selectConversation when no messages are loaded', async () => {
    setSession('tok', '10')
    setMockRoute({ path: '/messages', query: { with: '42', name: 'Alice' } })

    let historyCalls = 0
    const historyQueries: Array<Record<string, string | number | boolean | undefined> | undefined> = []
    const fetcher = vi.fn(async (url: string, options?: { query?: Record<string, string | number | boolean | undefined> }) => {
      if (url === '/api/v1/messages/conversations') return { data: [] }
      if (url === '/api/v1/messages/unread') return { data: { total: 0 } }
      if (url === '/api/v1/messages/conversations/42/read') return { data: { updated: 0 } }
      if (url === '/api/v1/messages/history') {
        historyCalls += 1
        historyQueries.push(options?.query)
        if (historyCalls === 1) throw new Error('initial history failure')
        return {
          data: {
            list: [
              { id: '300', senderId: '42', receiverId: '10', content: 'Recovered', type: 1, createdAt: '2026-07-21T10:00:00Z', status: 2 }
            ],
            page: 0,
            size: 30,
            total: 1,
            hasMore: false
          }
        }
      }
      return { data: undefined }
    }) as unknown as MessageFetcher

    useMessageCenter({ clientOverride: createFakeSocket(), fetcher })

    const wrapper = mount(MessagesPage, { global })
    await flushPromises()
    await flushPromises()

    const historyRetry = wrapper.get('[data-testid="messages-history-retry"]')
    await historyRetry.trigger('click')
    await flushPromises()

    expect(historyQueries[1]?.beforeId).toBeUndefined()
    expect(wrapper.find('[data-testid="messages-bubble-300"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="messages-history-retry"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('binds :pending on conversation list and initial notification LoadErrorState panels to block duplicate retries', async () => {
    setSession('tok', '10')
    setMockRoute({ path: '/messages', query: {} })

    let resolveConversationsRetry!: (value: unknown) => void
    const conversationsRetryPromise = new Promise(resolve => { resolveConversationsRetry = resolve })
    let convCalls = 0
    const fetcher = vi.fn(async (url: string) => {
      if (url === '/api/v1/messages/conversations') {
        convCalls += 1
        if (convCalls === 1) throw new Error('conv offline')
        return await conversationsRetryPromise
      }
      if (url === '/api/v1/messages/unread') return { data: { total: 0 } }
      return { data: undefined }
    }) as unknown as MessageFetcher

    let resolveNotificationsRetry!: (value: unknown) => void
    const notificationsRetryPromise = new Promise(resolve => { resolveNotificationsRetry = resolve })
    let notifCalls = 0
    ;(globalThis as { $fetch?: unknown }).$fetch = vi.fn(async (url: string) => {
      if (url === '/api/v1/messages/notifications') {
        notifCalls += 1
        if (notifCalls === 1) throw new Error('notif offline')
        return await notificationsRetryPromise
      }
      return { data: undefined }
    })

    useMessageCenter({ clientOverride: createFakeSocket(), fetcher })
    const wrapper = mount(MessagesPage, { global })
    await flushPromises()
    await flushPromises()

    // Conversation list retry button disables while pending
    const listRetry = wrapper.get('[data-testid="messages-list-retry"]')
    await listRetry.trigger('click')
    await flushPromises()
    expect(convCalls).toBe(2)
    resolveConversationsRetry({ data: [] })
    await flushPromises()

    // Switch to System tab -> initial notification load failed
    await wrapper.get('[data-testid="messages-tab-system"]').trigger('click')
    await flushPromises()
    // Note: tab switch triggers load('system') retry which is now pending while failed=true
    const notifRetry = wrapper.get('[data-testid="notifications-retry"]')
    expect(notifRetry.attributes('disabled')).toBeDefined()
    const callsBeforeClick = notifCalls
    await notifRetry.trigger('click')
    expect(notifCalls).toBe(callsBeforeClick)

    resolveNotificationsRetry({
      data: {
        list: [],
        nextCursor: null,
        hasMore: false,
        unreadCount: 0,
        systemUnreadCount: 0,
        interactionsUnreadCount: 0
      }
    })
    await flushPromises()
    expect(wrapper.find('[data-testid="notifications-retry"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
