import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { resetNuxtImportMocks, useI18n } from '#imports'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { useMessageCenter } from '../../app/composables/message/useMessageCenter'
import type { ChatMessageDTO, MessageFetcher } from '../../app/features/message/api/messages'
import {
  formatConversationItemPreview,
  formatMessagePreview,
  isImageMessageType
} from '../../app/features/message/model/preview'
import type {
  ConversationReadReceipt,
  MessageSocketClient,
  MessageSocketSendPayload,
  MessageSocketSubscriptionHandle
} from '../../app/features/message/realtime/socket'
import { useMessageCenterStore } from '../../app/stores/messageCenter'
import type { ApiId } from '../../app/utils/id'

interface FakeSocket extends MessageSocketClient {
  emitMessage(msg: unknown): void
  sent: MessageSocketSendPayload[]
}

function createFakeSocket(): FakeSocket {
  let messageHandler: ((msg: ChatMessageDTO) => void) | null = null
  const readyHandlers = new Set<() => void>()
  const sent: MessageSocketSendPayload[] = []
  let connected = false

  const noopHandle: MessageSocketSubscriptionHandle = { unsubscribe: () => {} }

  return {
    async connect() {
      connected = true
      for (const handler of readyHandlers) handler()
    },
    async disconnect() {
      connected = false
      messageHandler = null
      readyHandlers.clear()
    },
    isConnected() { return connected },
    onClose() { return () => {} },
    onReady(handler) {
      readyHandlers.add(handler)
      if (connected) handler()
      return () => { readyHandlers.delete(handler) }
    },
    subscribeMessages(handler, confirmed) {
      messageHandler = handler
      confirmed?.()
      return { unsubscribe: () => { messageHandler = null } }
    },
    subscribeRead() { return noopHandle },
    subscribeReadBulk(_handler: (receipt: ConversationReadReceipt) => void) { return noopHandle },
    sendMessage(payload) { sent.push(payload) },
    ack() {},
    emitMessage(msg) { messageHandler?.(msg as ChatMessageDTO) },
    sent
  }
}

function setSession(userId = '10') {
  const session = useAuthSession() as unknown as {
    authToken: { value: string | null }
    currentUser: { value: unknown }
  }
  session.authToken.value = 'test-token'
  session.currentUser.value = {
    id: userId,
    nickname: 'me',
    email: '',
    avatarGradient: 'g',
    avatarUrl: '',
    username: 'me',
    role: 'USER'
  }
}

function makeMessage(overrides: Partial<ChatMessageDTO> = {}): ChatMessageDTO {
  return {
    id: '500',
    senderId: '7',
    receiverId: '10',
    content: 'hello',
    type: 1,
    status: 1,
    createdAt: '2026-05-16T10:00:00Z',
    mediaAssetId: null,
    recalledAt: null,
    ...overrides
  }
}

function fetcherForConversations(conversations: Array<Record<string, unknown>>): MessageFetcher {
  return (async (url: string) => {
    if (url === '/api/v1/messages/conversations') return { data: conversations }
    if (url === '/api/v1/messages/unread') return { data: { total: 0 } }
    if (url === '/api/v1/messages/history') return { data: { list: [], page: 0, size: 30, total: 0, hasMore: false } }
    return { data: { updated: 0 } }
  }) as unknown as MessageFetcher
}

describe('DM conversation preview localization', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    resetNuxtImportMocks()
  })

  describe('preview formatting helpers', () => {
    it('detects numeric and string image message types', () => {
      expect(isImageMessageType(2)).toBe(true)
      expect(isImageMessageType('2')).toBe(true)
      expect(isImageMessageType('IMAGE')).toBe(true)
      expect(isImageMessageType('image')).toBe(true)
      expect(isImageMessageType(1)).toBe(false)
      expect(isImageMessageType('TEXT')).toBe(false)
      expect(isImageMessageType(null)).toBe(false)
      expect(isImageMessageType(undefined)).toBe(false)
    })

    it('formats image and recalled REST conversation previews in en-US and zh-CN', () => {
      const i18n = useI18n()

      i18n.setLocale('en-US')
      expect(formatConversationItemPreview({
        lastMessage: '[图片]',
        lastMessageType: 'IMAGE',
        lastMessageRecalled: false,
        lastMessageSenderId: '7'
      }, '10', i18n.t)).toBe('[Image]')

      expect(formatConversationItemPreview({
        lastMessage: '[图片] Order screenshot',
        lastMessageType: 2,
        lastMessageRecalled: false,
        lastMessageSenderId: '7'
      }, '10', i18n.t)).toBe('[Image] Order screenshot')

      expect(formatConversationItemPreview({
        lastMessage: '你撤回了一条消息',
        lastMessageType: 'IMAGE',
        lastMessageRecalled: true,
        lastMessageSenderId: '10'
      }, '10', i18n.t)).toBe('You recalled a message')

      expect(formatConversationItemPreview({
        lastMessage: '对方撤回了一条消息',
        lastMessageType: 'TEXT',
        lastMessageRecalled: true,
        lastMessageSenderId: '7'
      }, '10', i18n.t)).toBe('Message recalled')

      expect(formatConversationItemPreview({
        lastMessage: '对方撤回了一条消息',
        lastMessageType: 'TEXT',
        lastMessageRecalled: true,
        lastMessageSenderId: null
      }, '10', i18n.t)).toBe('Message recalled')

      i18n.setLocale('zh-CN')
      expect(formatConversationItemPreview({
        lastMessage: '[Image]',
        lastMessageType: 'IMAGE',
        lastMessageRecalled: false,
        lastMessageSenderId: '7'
      }, '10', i18n.t)).toBe('[图片]')

      expect(formatConversationItemPreview({
        lastMessage: '[Image] 订单截图',
        lastMessageType: 'IMAGE',
        lastMessageRecalled: false,
        lastMessageSenderId: '7'
      }, '10', i18n.t)).toBe('[图片] 订单截图')

      expect(formatConversationItemPreview({
        lastMessage: 'You recalled a message',
        lastMessageType: 'TEXT',
        lastMessageRecalled: true,
        lastMessageSenderId: '10'
      }, '10', i18n.t)).toBe('你撤回了一条消息')

      expect(formatConversationItemPreview({
        lastMessage: 'Message recalled',
        lastMessageType: 'TEXT',
        lastMessageRecalled: true,
        lastMessageSenderId: '7'
      }, '10', i18n.t)).toBe('对方撤回了一条消息')
    })

    it('falls back cleanly to raw lastMessage when structured metadata is omitted', () => {
      const i18n = useI18n()
      i18n.setLocale('en-US')

      expect(formatConversationItemPreview({
        lastMessage: 'Plain fallback preview'
      }, '10', i18n.t)).toBe('Plain fallback preview')

      expect(formatConversationItemPreview({
        lastMessage: 'Regular text message',
        lastMessageType: 'TEXT',
        lastMessageRecalled: false,
        lastMessageSenderId: '7'
      }, '10', i18n.t)).toBe('Regular text message')
    })

    it('uses non-Chinese default fallback labels in the store when no formatter is injected', () => {
      const store = useMessageCenterStore()

      store.upsertConversationFromMessage(
        makeMessage({ id: '101', senderId: '7', receiverId: '10', content: '', type: 2, mediaAssetId: '900' }),
        '10'
      )
      expect(store.conversations[0]?.lastMessage).toBe('[Image]')
      expect(store.conversations[0]?.lastMessageType).toBe('IMAGE')
      expect(store.conversations[0]?.lastMessageRecalled).toBe(false)
      expect(store.conversations[0]?.lastMessageSenderId).toBe('7')

      store.upsertConversationFromMessage(
        makeMessage({ id: '102', senderId: '7', receiverId: '10', content: 'Invoice', type: 2, mediaAssetId: '901' }),
        '10'
      )
      expect(store.conversations[0]?.lastMessage).toBe('[Image] Invoice')

      store.applyMessageRecalled(
        makeMessage({ id: '102', senderId: '7', receiverId: '10', content: '', type: 2, mediaAssetId: null, recalledAt: '2026-05-16T10:01:00Z' }),
        '10'
      )
      expect(store.conversations[0]?.lastMessage).toBe('Message recalled')
      expect(store.conversations[0]?.lastMessageRecalled).toBe(true)

      expect(formatMessagePreview(
        makeMessage({ senderId: '10', receiverId: '7', recalledAt: '2026-05-16T10:02:00Z' }),
        '10'
      )).toBe('You recalled a message')
    })
  })

  describe('useMessageCenter REST, WebSocket, and locale switch integration', () => {
    const restConversations: Array<Record<string, unknown>> = [
      {
        otherUserId: 7 as ApiId,
        otherUserName: 'Alice',
        otherUserAvatar: '',
        lastMessage: '[图片]',
        lastMessageId: 701,
        lastMessageType: 'IMAGE',
        lastMessageRecalled: false,
        lastMessageSenderId: 7,
        time: '2026-05-16T10:04:00',
        unreadCount: 1
      },
      {
        otherUserId: '8',
        otherUserName: 'Bob',
        otherUserAvatar: '',
        lastMessage: '[图片] Receipt',
        lastMessageId: '702',
        lastMessageType: 2,
        lastMessageRecalled: false,
        lastMessageSenderId: '8',
        time: '2026-05-16T10:03:00',
        unreadCount: 0
      },
      {
        otherUserId: '9',
        otherUserName: 'Carol',
        otherUserAvatar: '',
        lastMessage: '你撤回了一条消息',
        lastMessageId: '703',
        lastMessageType: 'TEXT',
        lastMessageRecalled: true,
        lastMessageSenderId: 10,
        time: '2026-05-16T10:02:00',
        unreadCount: 0
      },
      {
        otherUserId: '11',
        otherUserName: 'Dave',
        otherUserAvatar: '',
        lastMessage: '对方撤回了一条消息',
        lastMessageId: '704',
        lastMessageType: 'IMAGE',
        lastMessageRecalled: true,
        lastMessageSenderId: 11,
        time: '2026-05-16T10:01:00',
        unreadCount: 0
      },
      {
        otherUserId: '12',
        otherUserName: 'Eve',
        otherUserAvatar: '',
        lastMessage: 'Legacy preview without metadata',
        time: '2026-05-16T10:00:00',
        unreadCount: 0
      }
    ]

    it('localizes initial REST conversation previews in en-US without leaking Chinese text', async () => {
      const i18n = useI18n()
      i18n.setLocale('en-US')
      setSession('10')

      const center = useMessageCenter({
        clientOverride: createFakeSocket(),
        fetcher: fetcherForConversations(restConversations)
      })
      await center.loadConversations()

      expect(center.conversations.value.map(c => [c.otherUserId, c.lastMessage])).toEqual([
        ['7', '[Image]'],
        ['8', '[Image] Receipt'],
        ['9', 'You recalled a message'],
        ['11', 'Message recalled'],
        ['12', 'Legacy preview without metadata']
      ])
    })

    it('localizes initial REST conversation previews in zh-CN', async () => {
      const i18n = useI18n()
      i18n.setLocale('zh-CN')
      setSession('10')

      const center = useMessageCenter({
        clientOverride: createFakeSocket(),
        fetcher: fetcherForConversations(restConversations)
      })
      await center.loadConversations()

      expect(center.conversations.value.map(c => [c.otherUserId, c.lastMessage])).toEqual([
        ['7', '[图片]'],
        ['8', '[图片] Receipt'],
        ['9', '你撤回了一条消息'],
        ['11', '对方撤回了一条消息'],
        ['12', 'Legacy preview without metadata']
      ])
    })

    it('localizes live WebSocket image and recall previews and re-localizes when locale switches', async () => {
      const i18n = useI18n()
      i18n.setLocale('en-US')
      setSession('10')

      const socket = createFakeSocket()
      const center = useMessageCenter({
        clientOverride: socket,
        fetcher: fetcherForConversations(restConversations)
      })
      await center.ensureReady()

      // Live WebSocket image message from peer 7
      socket.emitMessage(makeMessage({
        id: '900',
        senderId: '7',
        receiverId: '10',
        content: 'New photo',
        type: 2,
        mediaAssetId: '5001'
      }))
      expect(center.conversations.value.find(c => c.otherUserId === '7')?.lastMessage).toBe('[Image] New photo')

      // Live WebSocket recall event from peer 7
      socket.emitMessage(makeMessage({
        id: '900',
        senderId: '7',
        receiverId: '10',
        content: '',
        type: 2,
        mediaAssetId: null,
        recalledAt: '2026-05-16T10:05:00Z'
      }))
      expect(center.conversations.value.find(c => c.otherUserId === '7')?.lastMessage).toBe('Message recalled')

      // Switch locale to zh-CN: both REST-loaded and WS-updated conversations re-localize immediately
      i18n.setLocale('zh-CN')
      expect(center.conversations.value.map(c => [c.otherUserId, c.lastMessage])).toEqual([
        ['7', '对方撤回了一条消息'],
        ['8', '[图片] Receipt'],
        ['9', '你撤回了一条消息'],
        ['11', '对方撤回了一条消息'],
        ['12', 'Legacy preview without metadata']
      ])

      // Switch back to en-US
      i18n.setLocale('en-US')
      expect(center.conversations.value.map(c => [c.otherUserId, c.lastMessage])).toEqual([
        ['7', 'Message recalled'],
        ['8', '[Image] Receipt'],
        ['9', 'You recalled a message'],
        ['11', 'Message recalled'],
        ['12', 'Legacy preview without metadata']
      ])
    })
  })
})
