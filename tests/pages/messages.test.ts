import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import MessagesPage from '../../app/pages/messages.vue'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { useMessageCenter } from '../../app/composables/messaging/useMessageCenter'
import type {
  MessageSocketClient,
  MessageSocketSendPayload,
  MessageSocketSubscriptionHandle
} from '../../app/features/message/realtime/message-socket'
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
    isConnected() { return connected },
    subscribeMessages(h) { messageHandler = h; return handle('msg') },
    subscribeRead(h) { readHandler = h; return handle('read') },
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
    return { code: 200, data: undefined } as never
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
      '/api/messages/conversations': { code: 200, data: [] },
      '/api/messages/unread-total': { code: 200, data: { total: 0 } },
      '/api/messages/history': { code: 200, data: { list: [], page: 0, size: 30, total: 0, hasMore: false } },
      '/api/messages/conversations/42/read': { code: 200, data: { updated: 0 } }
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
      '/api/messages/conversations': { code: 200, data: [] },
      '/api/messages/unread-total': { code: 200, data: { total: 0 } }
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

  it('sends a support draft through the existing private-message transport only on submit', async () => {
    setSession('tok', '10')
    setMockRoute({ path: '/messages', query: { shop: '11', product: '101' } })
    shopApi.contact.mockResolvedValue({ shop: { id: '11', displayName: '纪念品店', summary: null, avatarUrl: null },
      userId: '42', displayName: '店主', avatarUrl: null, product: { id: '101', title: '星光立牌', coverUrl: null } })
    const fetcher = fetcherForRoutes({
      '/api/messages/conversations': { code: 200, data: [] },
      '/api/messages/unread-total': { code: 200, data: { total: 0 } },
      '/api/messages/history': { code: 200, data: { list: [], page: 0, size: 30, total: 0, hasMore: false } }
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
})
