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
})
