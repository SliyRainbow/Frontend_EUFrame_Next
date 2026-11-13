import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useRuntimeConfig } from '#imports'
import {
  fetchConversations,
  CONVERSATION_PAGE_SIZE,
  fetchHistory,
  fetchUnreadTotal,
  markConversationAsRead,
  type ChatMessageDTO,
  type MessageFetcher
} from '../../features/message/api/messages'
import {
  createMessageSocketClient,
  type MessageSocketClient,
  type MessageSocketClientFactory
} from '../../features/message/realtime/message-socket'
import { useMessageCenterClientRuntime } from '../../runtime/message-center.client'
import { useMessageCenterStore } from '../../stores/message-center'
import { useAuthSession } from '../auth/useAuthSession'
import { normalizeId, type ApiId } from '../../utils/id'

export interface UseMessageCenterOptions {
  fetcher?: MessageFetcher
  apiBase?: string
  clientOverride?: MessageSocketClient
  clientFactory?: MessageSocketClientFactory
}

function makeClientId(): string {
  return `tmp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function normalizeChatMessage(message: ChatMessageDTO): ChatMessageDTO {
  const raw = message as ChatMessageDTO & { id: ApiId; senderId: ApiId; receiverId: ApiId }
  return {
    ...message,
    id: normalizeId(raw.id, 'message id'),
    senderId: normalizeId(raw.senderId, 'sender id'),
    receiverId: normalizeId(raw.receiverId, 'receiver id')
  }
}

export function useMessageCenter(options: UseMessageCenterOptions = {}) {
  const store = useMessageCenterStore()
  const state = storeToRefs(store)
  const auth = useAuthSession()
  const config = useRuntimeConfig()
  const runtime = useMessageCenterClientRuntime()

  function currentAccountId(): string | null {
    const id = auth.currentUser.value?.id
    return id == null ? null : String(id)
  }

  // 测试可在首个 facade 调用时注入；生产调用不传 options，不会覆盖已有配置。
  const hasOverrides = Boolean(options.fetcher || options.clientOverride || options.clientFactory || options.apiBase !== undefined)
  if (hasOverrides) {
    runtime.transportOverridesEnabled = true
    if (options.fetcher) runtime.fetcher = options.fetcher
    if (options.apiBase !== undefined) runtime.apiBase = options.apiBase
    if (options.clientOverride) runtime.clientOverride = options.clientOverride
    if (options.clientFactory) runtime.clientFactory = options.clientFactory
  } else if (!runtime.transportOverridesEnabled) {
    runtime.apiBase = config.public.apiBase as string | undefined
  }
  if (runtime.wsBase === undefined) {
    runtime.wsBase = (config.public.wsBase as string | undefined) || 'http://localhost:8080'
  }

  function buildServiceOptions() {
    const result: { fetcher?: MessageFetcher; apiBase?: string } = {}
    if (runtime.fetcher) result.fetcher = runtime.fetcher
    if (runtime.apiBase) result.apiBase = runtime.apiBase
    return result
  }

  function tearDownSubscriptions() {
    try { runtime.messagesSub?.unsubscribe() } catch { /* disconnected subscription */ }
    try { runtime.readSub?.unsubscribe() } catch { /* disconnected subscription */ }
    try { runtime.readBulkSub?.unsubscribe() } catch { /* disconnected subscription */ }
    runtime.messagesSub = null
    runtime.readSub = null
    runtime.readBulkSub = null
    if (runtime.unsubscribeReady) {
      try { runtime.unsubscribeReady() } catch { /* noop */ }
      runtime.unsubscribeReady = null
    }
  }

  function ensureClient(): MessageSocketClient {
    if (runtime.client) return runtime.client
    if (runtime.clientOverride) {
      runtime.client = runtime.clientOverride
      return runtime.client
    }
    runtime.client = createMessageSocketClient({
      wsBase: runtime.wsBase,
      authToken: auth.authToken.value ?? undefined,
      prepareAuthToken: async () => {
        const expected = auth.sessionKey.value
        const ticket = await auth.ensureWebSocketTicket()
        if (auth.sessionKey.value !== expected) throw new DOMException('Session changed', 'AbortError')
        return ticket
      },
      clientFactory: runtime.clientFactory
    })
    return runtime.client
  }

  function handleIncomingMessage(message: ChatMessageDTO, myId: ApiId, client: MessageSocketClient) {
    if (store.replacePendingMessage(message, myId)) return
    const shouldAck = store.appendIncomingMessage(message, myId)
    if (shouldAck) {
      try { client.ack(message.id) } catch { /* ack is best effort */ }
    }
    store.upsertConversationFromMessage(message, myId)
  }

  function attachSubscriptions(client: MessageSocketClient) {
    const id = auth.currentUser.value?.id
    if (!id) return
    try { runtime.messagesSub?.unsubscribe() } catch { /* noop */ }
    try { runtime.readSub?.unsubscribe() } catch { /* noop */ }
    try { runtime.readBulkSub?.unsubscribe() } catch { /* noop */ }
    runtime.messagesSub = client.subscribeMessages(message => handleIncomingMessage(message, id, client))
    runtime.readSub = client.subscribeRead(messageId => store.markMessageRead(messageId))
    runtime.readBulkSub = client.subscribeReadBulk((messageIds, receipt) => {
      if (receipt) store.markConversationReadThrough(receipt.readerId, receipt.readThroughId)
      else store.markMessagesRead(messageIds)
    })
  }

  async function connect() {
    if (typeof window === 'undefined' || !auth.authToken.value) return
    if (runtime.connectingPromise) return runtime.connectingPromise
    if (runtime.client && store.connected) return

    const client = ensureClient()
    const epoch = runtime.accountEpoch
    runtime.unsubscribeReady?.()
    runtime.unsubscribeReady = client.onReady(() => {
      if (epoch !== runtime.accountEpoch || client !== runtime.client) return
      store.connected = true
      store.error = null
      attachSubscriptions(client)
    })
    const pending = client.connect()
      .then(() => {
        if (epoch !== runtime.accountEpoch || client !== runtime.client) return
        store.connected = true
      })
      .catch((error) => {
        if (epoch !== runtime.accountEpoch || client !== runtime.client) return
        store.error = error
        store.connected = false
      })
      .finally(() => {
        if (runtime.connectingPromise === pending) runtime.connectingPromise = null
      })
    runtime.connectingPromise = pending
    return runtime.connectingPromise
  }

  async function disconnect() {
    runtime.accountEpoch += 1
    runtime.readyPromise = null
    runtime.readyUserId = null
    runtime.connectingPromise = null
    tearDownSubscriptions()
    store.connected = false
    const client = runtime.client
    runtime.client = null
    if (!client) return
    try { await client.disconnect() } catch { /* disconnect must not block logout */ }
  }

  async function loadConversations(append = false) {
    if (append && (store.pending || !store.hasMoreConversations)) return
    const accountId = currentAccountId()
    if (!accountId) {
      store.resetForAccount()
      return
    }
    const epoch = runtime.accountEpoch
    const requestToken = ++runtime.conversationLoadToken
    const page = append ? store.conversationPage + 1 : 0
    store.pending = true
    store.error = null
    try {
      const fresh = await fetchConversations(buildServiceOptions(), page)
      if (epoch !== runtime.accountEpoch || accountId !== currentAccountId()
          || requestToken !== runtime.conversationLoadToken) return
      store.conversationPage = page
      store.hasMoreConversations = fresh.length === CONVERSATION_PAGE_SIZE
      if (append) {
        const existing = new Set(store.conversations.map(item => item.otherUserId))
        store.conversations.push(...fresh.filter(item => !existing.has(item.otherUserId)))
        return
      }
      const activeId = store.activeOtherUserId
      if (activeId !== null && !fresh.some(c => c.otherUserId === activeId)) {
        const placeholder = store.conversations.find(c => c.otherUserId === activeId)
        if (placeholder) {
          store.conversations = [placeholder, ...fresh]
          return
        }
      }
      store.conversations = fresh
    } catch (error) {
      if (epoch === runtime.accountEpoch && accountId === currentAccountId()
          && requestToken === runtime.conversationLoadToken) store.error = error
    } finally {
      if (epoch === runtime.accountEpoch && accountId === currentAccountId()
          && requestToken === runtime.conversationLoadToken) store.pending = false
    }
  }

  async function refreshUnreadTotal() {
    const accountId = currentAccountId()
    if (!accountId) {
      store.unreadTotal = 0
      return
    }
    const epoch = runtime.accountEpoch
    try {
      const total = await fetchUnreadTotal(buildServiceOptions())
      if (epoch === runtime.accountEpoch && accountId === currentAccountId()) store.unreadTotal = total
    } catch (error) {
      if (epoch === runtime.accountEpoch && accountId === currentAccountId()) store.error = error
    }
  }

  async function openConversation(otherUserId: ApiId) {
    const normalizedOtherUserId = normalizeId(otherUserId, 'other user id')
    if (store.activeOtherUserId === normalizedOtherUserId && (store.activePending || !store.activeError)) return
    const loadToken = ++runtime.historyLoadToken
    store.activeOtherUserId = normalizedOtherUserId
    store.activeMessages = []
    store.activeError = null
    store.activeHasMore = false
    store.activeLoadingMore = false
    const accountId = currentAccountId()
    if (!accountId) return
    const epoch = runtime.accountEpoch
    store.activePending = true
    try {
      const page = await fetchHistory({ withUserId: normalizedOtherUserId, page: 0, size: 30 }, buildServiceOptions())
      if (loadToken !== runtime.historyLoadToken || epoch !== runtime.accountEpoch) return
      if (store.activeOtherUserId !== normalizedOtherUserId || accountId !== currentAccountId()) return

      const realIds = new Set<string>()
      const merged: ChatMessageDTO[] = []
      for (const message of page.list.map(normalizeChatMessage)) {
        if (!realIds.has(message.id)) {
          realIds.add(message.id)
          merged.push(message)
        }
      }
      const stragglers: ChatMessageDTO[] = []
      for (const message of store.activeMessages) {
        if (message.pending) stragglers.push(message)
        else if (!realIds.has(message.id)) {
          realIds.add(message.id)
          merged.push(message)
        }
      }
      merged.sort((a, b) => BigInt(a.id) < BigInt(b.id) ? -1 : 1)
      store.activeMessages = [...merged, ...stragglers]
      store.activeHasMore = page.hasMore

      const target = store.conversations.find(c => c.otherUserId === normalizedOtherUserId)
      if (target && target.unreadCount > 0) {
        const drop = target.unreadCount
        store.conversations = store.conversations.map(c => c.otherUserId === normalizedOtherUserId ? { ...c, unreadCount: 0 } : c)
        store.unreadTotal = Math.max(0, store.unreadTotal - drop)
      }
      void markConversationAsRead(normalizedOtherUserId, buildServiceOptions()).catch(() => undefined)
    } catch (error) {
      if (loadToken === runtime.historyLoadToken && epoch === runtime.accountEpoch) store.activeError = error
    } finally {
      if (loadToken === runtime.historyLoadToken && epoch === runtime.accountEpoch) store.activePending = false
    }
  }

  async function loadEarlierMessages() {
    const otherUserId = store.activeOtherUserId
    const accountId = currentAccountId()
    const beforeId = store.activeMessages.find(message => !message.pending)?.id
    if (!accountId || !otherUserId || !beforeId || !store.activeHasMore || store.activePending || store.activeLoadingMore) return
    const epoch = runtime.accountEpoch
    const token = ++runtime.historyLoadToken
    const current = () => epoch === runtime.accountEpoch && accountId === currentAccountId()
      && token === runtime.historyLoadToken && otherUserId === store.activeOtherUserId
    store.activeLoadingMore = true
    store.activeError = null
    try {
      const page = await fetchHistory({ withUserId: otherUserId, beforeId, page: 0, size: 30 }, buildServiceOptions())
      if (!current()) return
      const existing = new Set(store.activeMessages.map(message => message.id))
      store.activeMessages = [...page.list.map(normalizeChatMessage).filter(message => !existing.has(message.id)), ...store.activeMessages]
      store.activeHasMore = page.hasMore
    } catch (error) {
      if (current()) store.activeError = error
    } finally {
      if (current()) store.activeLoadingMore = false
    }
  }

  function closeConversation() {
    runtime.historyLoadToken += 1
    store.activeOtherUserId = null
    store.activeMessages = []
    store.activePending = store.activeLoadingMore = store.activeHasMore = false
    store.activeError = null
  }

  function seedConversation(otherUserId: ApiId, displayName?: string, avatar?: string | null) {
    const normalizedOtherUserId = normalizeId(otherUserId, 'other user id')
    const existing = store.conversations.find(c => c.otherUserId === normalizedOtherUserId)
    if (existing) {
      if ((displayName && (!existing.otherUserName || existing.otherUserName.startsWith('用户 ')))
          || (avatar && !existing.otherUserAvatar)) {
        store.conversations = store.conversations.map(c => c.otherUserId === normalizedOtherUserId
          ? { ...c, ...(displayName ? { otherUserName: displayName } : {}), ...(avatar ? { otherUserAvatar: avatar } : {}) }
          : c)
      }
      return
    }
    store.conversations = [{
      otherUserId: normalizedOtherUserId,
      otherUserName: displayName?.trim() || `用户 ${normalizedOtherUserId}`,
      otherUserAvatar: avatar || '',
      lastMessage: '',
      time: new Date().toISOString(),
      unreadCount: 0
    }, ...store.conversations]
  }

  function sendMessage(content: string) {
    const otherId = store.activeOtherUserId
    if (otherId === null) throw new Error('未选中会话')
    const trimmed = content.trim()
    if (!trimmed) return
    const myId = auth.currentUser.value?.id
    if (!myId) throw new Error('未登录，无法发送私信')

    const clientId = makeClientId()
    const placeholder: ChatMessageDTO = {
      id: `tmp-${runtime.tempIdCounter--}`,
      senderId: myId,
      receiverId: otherId,
      content: trimmed,
      type: 1,
      status: 1,
      createdAt: new Date().toISOString(),
      clientId,
      pending: true
    }
    store.activeMessages = [...store.activeMessages, placeholder]
    store.upsertConversationFromMessage(placeholder, myId)
    try {
      ensureClient().sendMessage({ receiverId: otherId, content: trimmed, clientId })
    } catch (error) {
      const idx = store.activeMessages.findIndex(message => message.clientId === clientId)
      const old = idx >= 0 ? store.activeMessages[idx] : undefined
      if (old) {
        const updated = store.activeMessages.slice()
        updated[idx] = { ...old, status: -1, pending: false }
        store.activeMessages = updated
      }
      throw error
    }
  }

  async function ensureReady() {
    if (typeof window === 'undefined') return
    const accountId = currentAccountId()
    if (!accountId) return
    if (store.initializedUserId === accountId && store.connected) return
    if (runtime.readyPromise && runtime.readyUserId === accountId) return runtime.readyPromise

    if (store.initializedUserId && store.initializedUserId !== accountId) {
      await disconnect()
      store.resetForAccount()
    }
    const epoch = runtime.accountEpoch
    runtime.readyUserId = accountId
    const promise = (async () => {
      if (!auth.authToken.value) await auth.ensureWebSocketTicket()
      if (!auth.authToken.value || epoch !== runtime.accountEpoch || accountId !== currentAccountId()) return
      await connect()
      if (epoch !== runtime.accountEpoch || accountId !== currentAccountId()) return
      await Promise.all([loadConversations(), refreshUnreadTotal()])
      if (epoch === runtime.accountEpoch && accountId === currentAccountId()) store.initializedUserId = accountId
    })().finally(() => {
      if (runtime.readyPromise === promise) {
        runtime.readyPromise = null
        runtime.readyUserId = null
      }
    })
    runtime.readyPromise = promise
    return promise
  }

  function clearMessageCenter() {
    void disconnect()
    store.resetForAccount()
  }

  return {
    ...state,
    hasUnread: computed(() => store.hasUnread),
    connect,
    disconnect,
    loadConversations,
    refreshUnreadTotal,
    openConversation,
    loadEarlierMessages,
    closeConversation,
    seedConversation,
    sendMessage,
    ensureReady,
    clearMessageCenter
  }
}
