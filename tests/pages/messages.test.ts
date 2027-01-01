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

interface MockUploadTask {
  id: string
  file: File
  status: string
  progress: number
  speed: number
  uploadedBytes: number
  session: { sessionId: string, assetId?: string } | null
  completion: { assetId?: string } | null
  error: Error | null
  start: () => Promise<void>
  cancel: () => Promise<void>
  dispose: () => void
}

const uploadMock = vi.hoisted(() => ({
  createTask: vi.fn<(file: File, mediaKind: string, purpose?: string) => MockUploadTask>(),
  removeTask: vi.fn<(task: MockUploadTask) => void>(),
  nextAssetId: '7001'
}))

vi.mock('../../app/composables/media/useMediaUpload', async () => {
  const { computed, shallowRef } = await import('vue')
  return {
    useMediaUpload: () => {
      const tasks = shallowRef<Array<{
        task: MockUploadTask
        id: string
        fileName: string
        byteSize: number
        status: string
        progress: number
        speed: number
        uploadedBytes: number
        sessionId: string | null
        assetId: string | null
        error: Error | null
      }>>([])
      const pending = shallowRef([])
      return {
        tasks,
        pending,
        activeCount: computed(() => tasks.value.filter(t => ['initializing', 'uploading', 'completing'].includes(t.status)).length),
        createTask(file: File, mediaKind: string, purpose?: string) {
          const custom = uploadMock.createTask(file, mediaKind, purpose)
          if (custom) return custom
          const task: MockUploadTask = {
            id: 'task-1',
            file,
            status: 'idle',
            progress: 0,
            speed: 0,
            uploadedBytes: 0,
            session: null,
            completion: null,
            error: null,
            async start() {
              task.status = 'completed'
              task.progress = 100
              task.completion = { assetId: uploadMock.nextAssetId }
            },
            async cancel() {
              task.status = 'canceled'
            },
            dispose() {}
          }
          return task
        },
        recover: vi.fn(),
        findPending: vi.fn(() => []),
        removeTask(task: MockUploadTask) {
          uploadMock.removeTask(task)
          tasks.value = tasks.value.filter(item => item.task !== task)
        },
        clearFinished: vi.fn()
      }
    }
  }
})

const lightboxMock = vi.hoisted(() => ({
  openImageLightbox: vi.fn()
}))

vi.mock('../../app/composables/ui/useImageLightbox', () => ({
  useImageLightbox: () => ({
    lightbox: { value: { open: false, title: '', images: [], index: 0 } },
    openImageLightbox: lightboxMock.openImageLightbox,
    selectLightboxImage: vi.fn(),
    closeImageLightbox: vi.fn()
  })
}))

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
    uploadMock.createTask.mockReset()
    uploadMock.removeTask.mockReset()
    uploadMock.nextAssetId = '7001'
    lightboxMock.openImageLightbox.mockReset()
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

  it('switches interaction sub-filters with per-chip unread badges, scoped mark-all-read, and links to notification settings', async () => {
    setSession('tok', '10')
    setMockRoute({ path: '/messages', query: {} })

    const fetchMock = vi.fn(async (url: string, options?: { method?: string, query?: Record<string, string | number | boolean | undefined> }) => {
      if (url === '/api/v1/messages/notifications' && options?.query?.category === 'system') {
        return {
          data: {
            list: [],
            nextCursor: null,
            hasMore: false,
            unreadCount: 6,
            systemUnreadCount: 1,
            interactionsUnreadCount: 5,
            repliesUnreadCount: 2,
            mentionsUnreadCount: 1,
            likesUnreadCount: 2
          }
        }
      }
      if (url === '/api/v1/messages/notifications' && options?.query?.category === 'interactions') {
        return {
          data: {
            list: [{
              id: 'int-all-1',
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
            unreadCount: 6,
            systemUnreadCount: 1,
            interactionsUnreadCount: 5,
            repliesUnreadCount: 2,
            mentionsUnreadCount: 1,
            likesUnreadCount: 2
          }
        }
      }
      if (url === '/api/v1/messages/notifications' && options?.query?.category === 'likes') {
        return {
          data: {
            list: [{
              id: 'like-1',
              type: 'FORUM_REPLY_LIKE',
              actorId: '50',
              actorName: 'Bob',
              actorAvatar: null,
              targetType: 'TOPIC',
              targetId: '9',
              payload: { topicTitle: 'Topic 9' },
              read: false,
              createdAt: '2026-11-06T00:02:00Z'
            }],
            nextCursor: null,
            hasMore: false,
            unreadCount: 6,
            systemUnreadCount: 1,
            interactionsUnreadCount: 5,
            repliesUnreadCount: 2,
            mentionsUnreadCount: 1,
            likesUnreadCount: 2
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

    // Quick link to /account/privacy is visible for authenticated users
    expect(wrapper.get('[data-testid="messages-notification-settings"]').attributes('href')).toBe('/account/privacy')

    // Open Interactions tab -> sub-filter chips & per-chip unread badges render
    await wrapper.get('[data-testid="messages-tab-interactions"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="notifications-interaction-filters"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="notifications-filter-interactions-unread"]').text()).toBe('5')
    expect(wrapper.get('[data-testid="notifications-filter-replies-unread"]').text()).toBe('2')
    expect(wrapper.get('[data-testid="notifications-filter-mentions-unread"]').text()).toBe('1')
    expect(wrapper.get('[data-testid="notifications-filter-likes-unread"]').text()).toBe('2')
    expect(wrapper.find('[data-testid="notification-int-all-1"]').exists()).toBe(true)

    // Switch to Likes chip -> loads category=likes
    await wrapper.get('[data-testid="notifications-filter-likes"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="notifications-filter-likes"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('[data-testid="notification-like-1"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="notification-int-all-1"]').exists()).toBe(false)

    // Mark all read on Likes sends category=likes and clears only likes badge
    await wrapper.get('[data-testid="notifications-mark-all"]').trigger('click')
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/messages/notifications/read',
      expect.objectContaining({ method: 'POST', query: { category: 'likes' } })
    )
    expect(wrapper.find('[data-testid="notifications-filter-likes-unread"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="notifications-filter-replies-unread"]').text()).toBe('2')
    expect(wrapper.get('[data-testid="notifications-filter-mentions-unread"]').text()).toBe('1')
    expect(wrapper.get('[data-testid="notifications-filter-interactions-unread"]').text()).toBe('3')
    wrapper.unmount()
  })

  it('shows inline retryable LoadErrorState on notification loadMore failure while preserving loaded items and blocking duplicate retries', async () => {
    setSession('tok', '10')
    setMockRoute({ path: '/messages', query: {} })

    let resolveRetry!: (value: unknown) => void
    const retryPromise = new Promise((resolve) => { resolveRetry = resolve })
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
    const conversationsRetryPromise = new Promise((resolve) => { resolveConversationsRetry = resolve })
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
    const notificationsRetryPromise = new Promise((resolve) => { resolveNotificationsRetry = resolve })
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

  it('uploads a PRIVATE_IMAGE attachment, previews it, sends image+caption with mediaAssetId, and opens lightbox on click', async () => {
    setSession('tok', '10')
    setMockRoute({ path: '/messages', query: { with: '42', name: 'Alice' } })

    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': { data: [] },
      '/api/v1/messages/unread': { data: { total: 0 } },
      '/api/v1/messages/history': {
        data: {
          list: [
            {
              id: '501',
              senderId: '42',
              receiverId: '10',
              content: '实拍图',
              type: 2,
              status: 2,
              mediaAssetId: '888',
              createdAt: new Date().toISOString()
            }
          ],
          page: 0,
          size: 30,
          total: 1,
          hasMore: false
        }
      },
      '/api/v1/messages/conversations/42/read': { data: { updated: 0 } }
    })
    const socket = createFakeSocket()
    useMessageCenter({ clientOverride: socket, fetcher })

    const wrapper = mount(MessagesPage, { global })
    await flushPromises()
    await flushPromises()

    // Inline image thumbnail renders /api/v1/media/888/content and opens lightbox on click
    const thumbBtn = wrapper.get('[data-testid="messages-image-501"]')
    expect(thumbBtn.get('img').attributes('src')).toBe('/api/v1/media/888/content')
    await thumbBtn.trigger('click')
    expect(lightboxMock.openImageLightbox).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Alice',
      index: 0,
      images: [expect.objectContaining({ id: '501', src: '/api/v1/media/888/content' })]
    }))

    // Selecting an invalid file (GIF) is rejected without creating an upload task
    const fileInput = wrapper.get<HTMLInputElement>('[data-testid="messages-image-input"]')
    const gif = new File(['gif'], 'bad.gif', { type: 'image/gif' })
    Object.defineProperty(fileInput.element, 'files', { value: [gif], configurable: true })
    await fileInput.trigger('change')
    await flushPromises()
    expect(uploadMock.createTask).not.toHaveBeenCalled()

    // Selecting a valid JPEG uploads as PRIVATE_IMAGE and enables sending image-only or with caption
    const jpg = new File(['jpeg-bytes'], 'order.jpg', { type: 'image/jpeg' })
    Object.defineProperty(fileInput.element, 'files', { value: [jpg], configurable: true })
    await fileInput.trigger('change')
    await flushPromises()

    expect(uploadMock.createTask).toHaveBeenCalledWith(jpg, 'IMAGE', 'PRIVATE_IMAGE')
    expect(wrapper.find('[data-testid="messages-image-preview"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="messages-chat-send"]').attributes('disabled')).toBeUndefined()

    await wrapper.get('[data-testid="messages-chat-input"]').setValue('看看细节')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(socket.sent).toHaveLength(1)
    expect(socket.sent[0]).toMatchObject({
      receiverId: '42',
      content: '看看细节',
      mediaAssetId: '7001'
    })
    expect(wrapper.find('[data-testid="messages-image-preview"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('shows recall only for own recent messages, recalls via POST, and handles realtime PRIVATE_MESSAGE_RECALLED', async () => {
    setSession('tok', '10')
    setMockRoute({ path: '/messages', query: { with: '42', name: 'Alice' } })

    const now = Date.now()
    const recentIso = new Date(now - 30_000).toISOString()
    const expiredIso = new Date(now - 180_000).toISOString()
    const recalledIso = new Date(now - 1_000).toISOString()

    const fetcher = vi.fn(async (url: string, opts?: { method?: string }) => {
      if (url === '/api/v1/messages/conversations') return { data: [] }
      if (url === '/api/v1/messages/unread') return { data: { total: 0 } }
      if (url === '/api/v1/messages/conversations/42/read') return { data: { updated: 0 } }
      if (url === '/api/v1/messages/history') {
        return {
          data: {
            list: [
              { id: '601', senderId: '10', receiverId: '42', content: '太早了', type: 1, status: 2, createdAt: expiredIso },
              { id: '602', senderId: '42', receiverId: '10', content: '对方发的', type: 1, status: 2, createdAt: recentIso },
              { id: '603', senderId: '10', receiverId: '42', content: '刚发错图', type: 2, status: 1, mediaAssetId: '999', createdAt: recentIso }
            ],
            page: 0,
            size: 30,
            total: 3,
            hasMore: false
          }
        }
      }
      if (url === '/api/v1/messages/603/recall' && opts?.method === 'POST') {
        return {
          data: {
            id: '603',
            senderId: '10',
            receiverId: '42',
            content: '',
            type: 2,
            status: 1,
            mediaAssetId: null,
            recalledAt: recalledIso,
            createdAt: recentIso
          }
        }
      }
      return { data: undefined }
    }) as unknown as MessageFetcher

    const socket = createFakeSocket()
    useMessageCenter({ clientOverride: socket, fetcher })

    const wrapper = mount(MessagesPage, { global })
    await flushPromises()
    await flushPromises()

    // Expired own message and peer's message do NOT show recall button; recent own message DOES
    expect(wrapper.find('[data-testid="messages-recall-601"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="messages-recall-602"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="messages-recall-603"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="messages-image-603"]').exists()).toBe(true)

    // Click recall -> calls POST and replaces bubble with recalled placeholder & removes image preview
    await wrapper.get('[data-testid="messages-recall-603"]').trigger('click')
    await flushPromises()

    expect(fetcher).toHaveBeenCalledWith(
      '/api/v1/messages/603/recall',
      expect.objectContaining({ method: 'POST' })
    )
    expect(wrapper.find('[data-testid="messages-recalled-603"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="messages-image-603"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="messages-recall-603"]').exists()).toBe(false)

    // Realtime PRIVATE_MESSAGE_RECALLED for peer's message 602 replaces bubble immediately
    socket.emitMessage({
      id: '602',
      senderId: '42',
      receiverId: '10',
      content: '',
      type: 1,
      status: 2,
      mediaAssetId: null,
      recalledAt: recalledIso,
      createdAt: recentIso
    })
    await flushPromises()

    expect(wrapper.find('[data-testid="messages-recalled-602"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('hides the recall button at exact expiry without polling and runs 0 timers when idle or hidden', async () => {
    vi.useFakeTimers()
    const baseMs = Date.parse('2026-05-16T10:01:00Z')
    vi.setSystemTime(baseMs)
    const setIntervalSpy = vi.spyOn(globalThis, 'setInterval')
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout')
    const setDocumentVisibility = (state: DocumentVisibilityState) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: state })
    }

    setSession('tok', '10')
    setMockRoute({ path: '/messages', query: { with: '42', name: 'Alice' } })

    const soonExpiringIso = new Date(baseMs - 110_000).toISOString()
    const laterExpiringIso = new Date(baseMs - 90_000).toISOString()
    const expiredIso = new Date(baseMs - 240_000).toISOString()

    const fetcher = vi.fn(async (url: string) => {
      if (url === '/api/v1/messages/conversations') return { data: [] }
      if (url === '/api/v1/messages/unread') return { data: { total: 0 } }
      if (url === '/api/v1/messages/conversations/42/read') return { data: { updated: 0 } }
      if (url === '/api/v1/messages/history') {
        return {
          data: {
            list: [
              { id: '701', senderId: '10', receiverId: '42', content: 'old', type: 1, status: 2, createdAt: expiredIso },
              { id: '702', senderId: '10', receiverId: '42', content: 'soon', type: 1, status: 1, createdAt: soonExpiringIso },
              { id: '703', senderId: '10', receiverId: '42', content: 'later', type: 1, status: 1, createdAt: laterExpiringIso }
            ],
            page: 0,
            size: 30,
            total: 3,
            hasMore: false
          }
        }
      }
      return { data: undefined }
    }) as unknown as MessageFetcher

    const socket = createFakeSocket()
    useMessageCenter({ clientOverride: socket, fetcher })

    const wrapper = mount(MessagesPage, { global })
    try {
      await flushPromises()
      await flushPromises()

      expect(setIntervalSpy).not.toHaveBeenCalled()
      expect(wrapper.find('[data-testid="messages-recall-701"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="messages-recall-702"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="messages-recall-703"]').exists()).toBe(true)

      // Message 702 expires at 10_001ms
      await vi.advanceTimersByTimeAsync(10_000)
      await flushPromises()
      expect(wrapper.find('[data-testid="messages-recall-702"]').exists()).toBe(true)

      await vi.advanceTimersByTimeAsync(1)
      await flushPromises()
      expect(wrapper.find('[data-testid="messages-recall-702"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="messages-recall-703"]').exists()).toBe(true)

      // Hide tab while message 703 is still recallable, advance past expiry, then return to visible
      setDocumentVisibility('hidden')
      document.dispatchEvent(new Event('visibilitychange'))
      await flushPromises()
      setTimeoutSpy.mockClear()

      await vi.advanceTimersByTimeAsync(25_000)
      expect(setTimeoutSpy).not.toHaveBeenCalled()

      setDocumentVisibility('visible')
      document.dispatchEvent(new Event('visibilitychange'))
      await flushPromises()
      expect(wrapper.find('[data-testid="messages-recall-703"]').exists()).toBe(false)

      // Remaining 5 minutes idle triggers 0 timer wakeups
      setTimeoutSpy.mockClear()
      await vi.advanceTimersByTimeAsync(5 * 60 * 1000)
      expect(setTimeoutSpy).not.toHaveBeenCalled()
      expect(setIntervalSpy).not.toHaveBeenCalled()
    } finally {
      setDocumentVisibility('visible')
      wrapper.unmount()
      setIntervalSpy.mockRestore()
      setTimeoutSpy.mockRestore()
      vi.useRealTimers()
    }
  })

  it('hides a conversation after confirmation, removes it from the list, and closes the active chat', async () => {
    setSession('tok', '10')
    setMockRoute({ path: '/messages', query: {} })

    const fetcher = vi.fn(async (url: string, opts?: { method?: string }) => {
      if (url === '/api/v1/messages/conversations') {
        return {
          data: [
            { otherUserId: '42', otherUserName: 'Alice', otherUserAvatar: '', lastMessage: 'hello', time: '2026-05-16T10:00:00Z', unreadCount: 1 },
            { otherUserId: '43', otherUserName: 'Bob', otherUserAvatar: '', lastMessage: 'world', time: '2026-05-16T09:00:00Z', unreadCount: 0 }
          ]
        }
      }
      if (url === '/api/v1/messages/unread') return { data: { total: 1 } }
      if (url === '/api/v1/messages/history') return { data: { list: [], page: 0, size: 30, total: 0, hasMore: false } }
      if (url === '/api/v1/messages/conversations/42/read') return { data: { updated: 0 } }
      if (url === '/api/v1/messages/conversations/42' && opts?.method === 'DELETE') {
        return undefined
      }
      return { data: undefined }
    }) as unknown as MessageFetcher

    const socket = createFakeSocket()
    useMessageCenter({ clientOverride: socket, fetcher })

    const wrapper = mount(MessagesPage, { global: { stubs: { ...global.stubs, Teleport: true } } })
    await flushPromises()
    await flushPromises()
    await wrapper.get('[data-testid="messages-conversation-42"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="messages-chat-header"]').exists()).toBe(true)

    // Click hide button -> opens confirmation dialog
    await wrapper.get('[data-testid="messages-conversation-hide-42"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="messages-hide-dialog"]').exists()).toBe(true)

    // Confirm -> calls DELETE, removes Alice from sidebar, clears active chat
    await wrapper.get('[data-testid="messages-hide-confirm"]').trigger('click')
    await flushPromises()

    expect(fetcher).toHaveBeenCalledWith(
      '/api/v1/messages/conversations/42',
      expect.objectContaining({ method: 'DELETE' })
    )
    expect(wrapper.find('[data-testid="messages-conversation-42"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="messages-conversation-43"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="messages-chat-header"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('renders conversation rows as native buttons inside li with aria-current and sibling hide buttons', async () => {
    setSession('tok', '10')
    setMockRoute({ path: '/messages', query: {} })

    const fetcher = fetcherForRoutes({
      '/api/v1/messages/conversations': {
        data: [
          { otherUserId: '42', otherUserName: 'Alice', otherUserAvatar: '', lastMessage: 'hello', time: '2026-05-16T10:00:00Z', unreadCount: 1 },
          { otherUserId: '43', otherUserName: 'Bob', otherUserAvatar: '', lastMessage: 'world', time: '2026-05-16T09:00:00Z', unreadCount: 0 }
        ]
      },
      '/api/v1/messages/unread': { data: { total: 1 } },
      '/api/v1/messages/history': { data: { list: [], page: 0, size: 30, total: 0, hasMore: false } },
      '/api/v1/messages/conversations/42/read': { data: { updated: 0 } }
    })
    useMessageCenter({ clientOverride: createFakeSocket(), fetcher })

    const wrapper = mount(MessagesPage, { global: { stubs: { ...global.stubs, Teleport: true } } })
    await flushPromises()
    await flushPromises()

    const aliceBtn = wrapper.get('[data-testid="messages-conversation-42"]')
    const bobBtn = wrapper.get('[data-testid="messages-conversation-43"]')
    const aliceHideBtn = wrapper.get('[data-testid="messages-conversation-hide-42"]')

    expect(aliceBtn.element.tagName).toBe('BUTTON')
    expect(aliceBtn.attributes('type')).toBe('button')
    expect(aliceBtn.element.parentElement?.tagName).toBe('LI')
    expect(aliceBtn.attributes('aria-current')).toBeUndefined()
    expect(bobBtn.attributes('aria-current')).toBeUndefined()

    // Hide button must be a sibling of the select button inside <li>, never nested inside it
    expect(aliceHideBtn.element.tagName).toBe('BUTTON')
    expect(aliceHideBtn.attributes('type')).toBe('button')
    expect(aliceBtn.element.contains(aliceHideBtn.element)).toBe(false)
    expect(aliceHideBtn.element.parentElement).toBe(aliceBtn.element.parentElement)

    // Clicking the parent <li> does not select the conversation
    const aliceLi = aliceBtn.element.parentElement!
    aliceLi.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flushPromises()
    expect(wrapper.find('[data-testid="messages-chat-header"]').exists()).toBe(false)

    // Activating the native conversation button selects it and sets aria-current="true"
    await aliceBtn.trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="messages-conversation-42"]').attributes('aria-current')).toBe('true')
    expect(wrapper.get('[data-testid="messages-conversation-43"]').attributes('aria-current')).toBeUndefined()
    expect(wrapper.find('[data-testid="messages-chat-header"]').exists()).toBe(true)

    // Clicking the sibling hide button opens the dialog without re-triggering conversation selection
    await aliceHideBtn.trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="messages-hide-dialog"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('renders notification items as native buttons inside li and opens them on activation', async () => {
    setSession('tok', '10')
    setMockRoute({ path: '/messages', query: {} })

    const fetchMock = vi.fn(async (url: string, options?: { method?: string, query?: Record<string, string | number | boolean | undefined> }) => {
      if (url === '/api/v1/messages/notifications' && options?.query?.category === 'system') {
        return {
          data: {
            list: [{
              id: 'sys-99',
              type: 'ORDER_SHIPPED',
              actorId: null,
              actorName: null,
              actorAvatar: null,
              targetType: 'ORDER',
              targetId: '99',
              payload: { title: 'Order #99' },
              read: false,
              createdAt: '2026-11-06T00:00:00Z'
            }],
            nextCursor: null,
            hasMore: false,
            unreadCount: 1,
            systemUnreadCount: 1,
            interactionsUnreadCount: 0
          }
        }
      }
      if (url === '/api/v1/messages/notifications/sys-99/read' && options?.method === 'POST') {
        return { data: { updated: 1 } }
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

    const notifBtn = wrapper.get('[data-testid="notification-sys-99"]')
    expect(notifBtn.element.tagName).toBe('BUTTON')
    expect(notifBtn.attributes('type')).toBe('button')
    expect(notifBtn.element.parentElement?.tagName).toBe('LI')

    // Clicking the parent <li> does not trigger openNotification
    const notifLi = notifBtn.element.parentElement!
    notifLi.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flushPromises()
    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/v1/messages/notifications/sys-99/read',
      expect.anything()
    )

    // Activating the native button marks the notification read
    await notifBtn.trigger('click')
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/messages/notifications/sys-99/read',
      expect.objectContaining({ method: 'POST' })
    )
    wrapper.unmount()
  })

  it('renders localized like copy instead of fallback text for ARTICLE_LIKE and ARTICLE_COMMENT_LIKE', async () => {
    setSession('tok', '10')
    setMockRoute({ path: '/messages', query: {} })

    const fetchMock = vi.fn(async (url: string, options?: { query?: Record<string, string | number | boolean | undefined> }) => {
      if (url === '/api/v1/messages/notifications' && options?.query?.category === 'system') {
        return {
          data: {
            list: [],
            nextCursor: null,
            hasMore: false,
            unreadCount: 2,
            systemUnreadCount: 0,
            interactionsUnreadCount: 2,
            repliesUnreadCount: 0,
            mentionsUnreadCount: 0,
            likesUnreadCount: 2
          }
        }
      }
      if (url === '/api/v1/messages/notifications' && (options?.query?.category === 'interactions' || options?.query?.category === 'likes')) {
        return {
          data: {
            list: [
              {
                id: 'art-like-1',
                type: 'ARTICLE_LIKE',
                actorId: '61',
                actorName: 'Alice',
                actorAvatar: null,
                targetType: 'ARTICLE',
                targetId: '101',
                payload: { articleTitle: '星光插画', articleType: 'GALLERY' },
                read: false,
                createdAt: '2026-11-06T00:02:00Z'
              },
              {
                id: 'art-comment-like-1',
                type: 'ARTICLE_COMMENT_LIKE',
                actorId: '62',
                actorName: 'Bob',
                actorAvatar: null,
                targetType: 'ARTICLE',
                targetId: '101',
                payload: { articleTitle: '星光插画', articleType: 'GALLERY', commentId: '501', excerpt: '构图很棒' },
                read: false,
                createdAt: '2026-11-06T00:03:00Z'
              }
            ],
            nextCursor: null,
            hasMore: false,
            unreadCount: 2,
            systemUnreadCount: 0,
            interactionsUnreadCount: 2,
            repliesUnreadCount: 0,
            mentionsUnreadCount: 0,
            likesUnreadCount: 2
          }
        }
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
    await wrapper.get('[data-testid="messages-tab-interactions"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="notifications-filter-likes"]').trigger('click')
    await flushPromises()

    const articleLikeEl = wrapper.get('[data-testid="notification-art-like-1"]')
    expect(articleLikeEl.text()).toContain('Alice')
    expect(articleLikeEl.text()).toContain('赞了你的作品')
    expect(articleLikeEl.text()).toContain('《星光插画》')
    expect(articleLikeEl.text()).not.toContain('给你发来一条通知')

    const commentLikeEl = wrapper.get('[data-testid="notification-art-comment-like-1"]')
    expect(commentLikeEl.text()).toContain('Bob')
    expect(commentLikeEl.text()).toContain('赞了你的评论')
    expect(commentLikeEl.text()).toContain('《星光插画》')
    expect(commentLikeEl.text()).toContain('构图很棒')
    expect(commentLikeEl.text()).not.toContain('给你发来一条通知')
    wrapper.unmount()
  })
})
