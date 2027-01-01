import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import MessagesPage from '../../app/pages/messages.vue'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { useMessageCenter } from '../../app/composables/message/useMessageCenter'
import type {
  MessageSocketClient,
  MessageSocketSubscriptionHandle
} from '../../app/features/message/realtime/socket'
import type { MessageFetcher } from '../../app/features/message/api/messages'

const blockApi = vi.hoisted(() => ({
  fetchBlockStatus: vi.fn<(targetUserId: string, options?: unknown) => Promise<{ blocked: boolean }>>(),
  blockUser: vi.fn<(targetUserId: string, options?: unknown) => Promise<void>>(),
  unblockUser: vi.fn<(targetUserId: string, options?: unknown) => Promise<void>>()
}))

vi.mock('../../app/features/user/api/userBlocks', () => ({
  fetchBlockStatus: blockApi.fetchBlockStatus,
  blockUser: blockApi.blockUser,
  unblockUser: blockApi.unblockUser
}))

const shopApi = vi.hoisted(() => ({
  contact: vi.fn<() => Promise<null>>()
}))
vi.mock('../../app/features/commerce/api/shop', () => ({
  fetchShopContact: shopApi.contact
}))

const profileApi = vi.hoisted(() => ({
  fetchUserProfile: vi.fn<(userId: string, options?: unknown) => Promise<{ nickname: string, avatar: string | null }>>()
}))
vi.mock('../../app/features/user/api/profile', () => ({
  fetchUserProfile: profileApi.fetchUserProfile
}))

function createFakeSocket(): MessageSocketClient {
  let connected = false
  const readyHandlers = new Set<() => void>()
  const emptyHandle: MessageSocketSubscriptionHandle = { unsubscribe() {} }
  return {
    async connect() {
      connected = true
      readyHandlers.forEach(handler => handler())
    },
    async disconnect() {
      connected = false
    },
    isConnected() {
      return connected
    },
    subscribeMessages(_h, confirmed) {
      confirmed?.()
      return emptyHandle
    },
    subscribeRead() {
      return emptyHandle
    },
    subscribeReadBulk() {
      return emptyHandle
    },
    onClose() {
      return () => {}
    },
    onReady(handler) {
      readyHandlers.add(handler)
      if (connected) handler()
      return () => { readyHandlers.delete(handler) }
    },
    sendMessage() {},
    ack() {}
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

function createConversationsFetcher(): MessageFetcher {
  return vi.fn(async (url: string) => {
    if (url.startsWith('/api/v1/messages/conversations')) {
      return {
        data: [
          {
            otherUserId: '42',
            otherUserName: 'Alice',
            otherUserAvatar: '',
            lastMessage: 'Hello',
            time: '2026-12-20T10:00:00Z',
            unreadCount: 0
          },
          {
            otherUserId: '43',
            otherUserName: 'Bob',
            otherUserAvatar: '',
            lastMessage: 'Hi',
            time: '2026-12-20T10:01:00Z',
            unreadCount: 0
          }
        ]
      }
    }
    if (url.startsWith('/api/v1/messages/history')) {
      return { data: { content: [], last: true } }
    }
    if (url.startsWith('/api/v1/messages/unread')) {
      return { data: { total: 0 } }
    }
    if (url.startsWith('/api/v1/messages/notifications')) {
      return { data: { list: [], total: 0, unreadCount: 0 } }
    }
    return { data: undefined }
  }) as unknown as MessageFetcher
}

const mountOptions = {
  global: {
    stubs: {
      NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
      UIcon: { props: ['name'], template: '<span :name="name" />' },
      Teleport: true
    }
  }
}

beforeEach(() => {
  setActivePinia(createPinia())
  resetNuxtImportMocks()
  setMockRoute({ path: '/messages', query: {} })
  useMessageCenter({ clientOverride: createFakeSocket() }).clearMessageCenter()
  setSession('tok', '10')
  blockApi.fetchBlockStatus.mockReset().mockResolvedValue({ blocked: false })
  blockApi.blockUser.mockReset().mockResolvedValue(undefined)
  blockApi.unblockUser.mockReset().mockResolvedValue(undefined)
  shopApi.contact.mockReset().mockResolvedValue(null)
  profileApi.fetchUserProfile.mockReset().mockResolvedValue({ nickname: 'Alice', avatar: null })
})

afterEach(() => {
  useMessageCenter().clearMessageCenter()
  setSession(null)
})

describe('messages page user blocking', () => {
  it('prompts for confirmation before blocking and only calls blockUser after confirming', async () => {
    useMessageCenter({ clientOverride: createFakeSocket(), fetcher: createConversationsFetcher() })
    const wrapper = mount(MessagesPage, mountOptions)
    await flushPromises()
    await flushPromises()

    await wrapper.get('[data-testid="messages-conversation-42"]').trigger('click')
    await flushPromises()

    // Clicking block opens confirmation dialog without calling blockUser immediately.
    await wrapper.get('[data-testid="messages-block-toggle"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="messages-block-confirm"]').exists()).toBe(true)
    expect(blockApi.blockUser).not.toHaveBeenCalled()

    // Confirming calls blockUser, closes dialog, and updates toggle label to unblocked state.
    await wrapper.get('[data-testid="messages-block-confirm-submit"]').trigger('click')
    await flushPromises()

    expect(blockApi.blockUser).toHaveBeenCalledTimes(1)
    expect(blockApi.blockUser).toHaveBeenCalledWith('42', expect.any(Object))
    expect(wrapper.find('[data-testid="messages-block-confirm"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="messages-block-toggle"]').text()).toContain('已屏蔽')

    // Unblocking runs directly without opening the block confirmation dialog.
    await wrapper.get('[data-testid="messages-block-toggle"]').trigger('click')
    await flushPromises()

    expect(blockApi.unblockUser).toHaveBeenCalledTimes(1)
    expect(blockApi.unblockUser).toHaveBeenCalledWith('42', expect.any(Object))
    expect(wrapper.find('[data-testid="messages-block-confirm"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="messages-block-toggle"]').text()).toContain('屏蔽对方')

    wrapper.unmount()
  })

  it('ignores stale fetchBlockStatus responses after switching threads', async () => {
    const deferred: Array<{ userId: string, resolve: (value: { blocked: boolean }) => void }> = []
    blockApi.fetchBlockStatus.mockImplementation((targetUserId: string) => new Promise((resolve) => {
      deferred.push({ userId: targetUserId, resolve })
    }))

    useMessageCenter({ clientOverride: createFakeSocket(), fetcher: createConversationsFetcher() })
    const wrapper = mount(MessagesPage, mountOptions)
    await flushPromises()
    await flushPromises()

    // Select thread 42 (seq 1), switch to 43 (seq 2), then back to 42 (seq 3).
    await wrapper.get('[data-testid="messages-conversation-42"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="messages-conversation-43"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="messages-conversation-42"]').trigger('click')
    await flushPromises()

    expect(deferred.map(entry => entry.userId)).toEqual(['42', '43', '42'])

    // Latest request for 42 resolves as not blocked.
    deferred[2]!.resolve({ blocked: false })
    await flushPromises()
    expect(wrapper.get('[data-testid="messages-block-toggle"]').text()).toContain('屏蔽对方')

    // Stale seq 1 for 42 and seq 2 for 43 resolve late as blocked — both must be ignored.
    deferred[0]!.resolve({ blocked: true })
    deferred[1]!.resolve({ blocked: true })
    await flushPromises()
    expect(wrapper.get('[data-testid="messages-block-toggle"]').text()).toContain('屏蔽对方')

    wrapper.unmount()
  })

  it('does not apply block state to the new thread when switching during toggleBlockActiveUser', async () => {
    let finishBlock!: () => void
    blockApi.blockUser.mockImplementationOnce(() => new Promise<void>((resolve) => {
      finishBlock = resolve
    }))

    useMessageCenter({ clientOverride: createFakeSocket(), fetcher: createConversationsFetcher() })
    const wrapper = mount(MessagesPage, mountOptions)
    await flushPromises()
    await flushPromises()

    await wrapper.get('[data-testid="messages-conversation-42"]').trigger('click')
    await flushPromises()

    await wrapper.get('[data-testid="messages-block-toggle"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="messages-block-confirm-submit"]').trigger('click')
    await flushPromises()

    // Switch to thread 43 while blockUser('42') is still pending.
    await wrapper.get('[data-testid="messages-conversation-43"]').trigger('click')
    await flushPromises()

    finishBlock()
    await flushPromises()

    // Thread 43 must remain unblocked.
    expect(wrapper.get('[data-testid="messages-block-toggle"]').text()).toContain('屏蔽对方')

    wrapper.unmount()
  })

  it('starts fetchBlockStatus immediately for ?with= deep links while ensureReady and fetchUserProfile are still pending', async () => {
    let resolveConversations!: (value: unknown) => void
    let resolveProfile!: (value: { nickname: string, avatar: string | null }) => void
    let resolveBlockStatus!: (value: { blocked: boolean }) => void

    const fetcher = vi.fn(async (url: string) => {
      if (url.startsWith('/api/v1/messages/conversations')) {
        return new Promise((resolve) => { resolveConversations = resolve })
      }
      if (url.startsWith('/api/v1/messages/history')) {
        return { data: { list: [], hasMore: false } }
      }
      if (url.startsWith('/api/v1/messages/unread')) {
        return { data: { total: 0 } }
      }
      if (url.startsWith('/api/v1/messages/notifications')) {
        return { data: { list: [], total: 0, unreadCount: 0 } }
      }
      return { data: undefined }
    }) as unknown as MessageFetcher

    profileApi.fetchUserProfile.mockImplementationOnce(() => new Promise((resolve) => {
      resolveProfile = resolve
    }))
    blockApi.fetchBlockStatus.mockImplementationOnce(() => new Promise((resolve) => {
      resolveBlockStatus = resolve
    }))

    setMockRoute({ path: '/messages', query: { with: '88', name: 'Pending Name' } })
    useMessageCenter({ clientOverride: createFakeSocket(), fetcher })
    const wrapper = mount(MessagesPage, mountOptions)
    await flushPromises()

    // fetchBlockStatus starts before ensureReady (conversations) and fetchUserProfile settle.
    expect(blockApi.fetchBlockStatus).toHaveBeenCalledTimes(1)
    expect(blockApi.fetchBlockStatus).toHaveBeenCalledWith('88', expect.any(Object))
    expect(profileApi.fetchUserProfile).toHaveBeenCalledTimes(1)

    resolveBlockStatus({ blocked: true })
    await flushPromises()
    expect(wrapper.get('[data-testid="messages-block-toggle"]').text()).toContain('已屏蔽')

    resolveProfile({ nickname: 'Resolved Name', avatar: null })
    resolveConversations({ data: [] })
    await flushPromises()
    expect(wrapper.get('[data-testid="messages-chat-header"]').text()).toContain('Resolved Name')

    wrapper.unmount()
  })
})
