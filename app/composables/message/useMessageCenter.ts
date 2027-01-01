import { computed, effectScope, nextTick, watch } from 'vue'
import { privateMessageDelivery } from '../../runtime/privateMessageDelivery.client'
import { storeToRefs } from 'pinia'
import { useNuxtApp, useRuntimeConfig } from '#imports'
import {
  fetchConversations,
  CONVERSATION_PAGE_SIZE,
  fetchHistory,
  fetchUnreadTotal,
  hideConversation as hideConversationApi,
  markConversationAsRead,
  recallMessage as recallMessageApi,
  type ChatMessageDTO,
  type MessageFetcher
} from '../../features/message/api/messages'
import {
  fetchNotificationUnreadTotal,
  type NotificationItem
} from '../../features/message/api/notifications'
import {
  createMessageSocketClient,
  type MessageSocketClient,
  type MessageSocketClientFactory
} from '../../features/message/realtime/socket'
import { useMessageCenterClientRuntime } from '../../runtime/messageCenter.client'
import { useMessageCenterStore } from '../../stores/messageCenter'
import { useAuthSession } from '../auth/useAuthSession'
import { useFeedback } from '../ui/useFeedback'
import { mergeMessageHistory } from '../../features/message/model/history'
import { formatConversationItemPreview, formatMessagePreview } from '../../features/message/model/preview'
import { isValidId, normalizeId, type ApiId } from '../../utils/id'

const localeSyncedStores = new WeakSet<object>()

export interface UseMessageCenterOptions {
  fetcher?: MessageFetcher
  apiBase?: string
  clientOverride?: MessageSocketClient
  clientFactory?: MessageSocketClientFactory
}

interface I18nTranslator {
  locale?: string | { value: string }
  t(key: string, values?: Record<string, unknown>): string
}

export function useMessageCenter(options: UseMessageCenterOptions = {}) {
  /** 从 Nuxt 实例读取全局翻译器，支持组件与客户端插件等非 setup 调用上下文。 */
  const nuxtApp = useNuxtApp() as { $i18n?: I18nTranslator }
  const t = (key: string, values?: Record<string, unknown>): string => {
    const i18n = nuxtApp.$i18n
    if (!i18n) return key
    return values ? i18n.t(key, values) : i18n.t(key)
  }
  const store = useMessageCenterStore()
  const state = storeToRefs(store)
  const auth = useAuthSession()
  const feedback = useFeedback()
  const config = useRuntimeConfig()
  const runtime = useMessageCenterClientRuntime()

  const formatFallbackUserName = (id: string) => t('user.fallbackName', { id })
  const formatConversationPreview = (message: ChatMessageDTO, currentId: string): string =>
    formatMessagePreview(message, currentId, t)
  const formatRestConversationPreview = (
    conversation: Parameters<typeof formatConversationItemPreview>[0],
    accountId: string | null
  ): string => formatConversationItemPreview(conversation, accountId, t)

  if (nuxtApp.$i18n?.locale && !localeSyncedStores.has(store)) {
    localeSyncedStores.add(store)
    const scope = effectScope(true)
    scope.run(() => {
      watch(
        () => {
          const currentLocale = nuxtApp.$i18n?.locale
          return typeof currentLocale === 'string' ? currentLocale : currentLocale?.value
        },
        () => {
          store.refreshConversationPreviews(currentAccountId(), formatRestConversationPreview)
        },
        { flush: 'sync' }
      )
    })
  }

  const delivery = privateMessageDelivery(store, runtime, currentAccountId, () => runtime.client, {
    noConversationSelected: () => t('common.errors.noConversationSelected'),
    notLoggedIn: () => t('common.errors.notLoggedInCannotSendMessage'),
    disconnected: () => t('common.errors.messageConnectionDisconnected'),
    fallbackUserName: formatFallbackUserName,
    formatPreview: formatConversationPreview
  })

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
    const configuredWsBase = typeof config.public.wsBase === 'string' ? config.public.wsBase.trim() : ''
    if (configuredWsBase) runtime.wsBase = configuredWsBase
  }

  function buildServiceOptions() {
    const result: { fetcher?: MessageFetcher, apiBase?: string } = {}
    if (runtime.fetcher) result.fetcher = runtime.fetcher
    if (runtime.apiBase) result.apiBase = runtime.apiBase
    return result
  }

  function tearDownSubscriptions() {
    try { runtime.messagesSub?.unsubscribe() } catch { /* disconnected subscription */ }
    try { runtime.readSub?.unsubscribe() } catch { /* disconnected subscription */ }
    try { runtime.readBulkSub?.unsubscribe() } catch { /* disconnected subscription */ }
    try { runtime.notificationsSub?.unsubscribe() } catch { /* disconnected subscription */ }
    try { runtime.errorsSub?.unsubscribe() } catch { /* disconnected subscription */ }
    runtime.messagesSub = null
    runtime.readSub = null
    runtime.readBulkSub = null
    runtime.notificationsSub = null
    runtime.errorsSub = null
    if (runtime.unsubscribeConnection) {
      try { runtime.unsubscribeConnection() } catch { /* noop */ }
      runtime.unsubscribeConnection = null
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

  function handleIncomingMessage(incoming: ChatMessageDTO, myId: ApiId, client: MessageSocketClient) {
    const message: ChatMessageDTO = {
      ...incoming,
      content: incoming.content ?? '',
      senderId: normalizeId(incoming.senderId),
      receiverId: normalizeId(incoming.receiverId),
      id: normalizeId(incoming.id),
      mediaAssetId: incoming.mediaAssetId != null ? normalizeId(incoming.mediaAssetId, 'media asset id') : null,
      recalledAt: incoming.recalledAt ?? null
    }
    runtime.inboxRevision++
    // Realtime PRIVATE_MESSAGE_RECALLED arrives on /exchange/amq.direct/messages with recalledAt set.
    // Handle it before recentDeliveries deduplication so recently-delivered messages still update immediately.
    if (message.recalledAt) {
      const recallKey = `recall:${message.id}`
      if (runtime.recentDeliveries.has(recallKey)) return
      runtime.recentDeliveries.add(recallKey)
      if (runtime.recentDeliveries.size > 2048) runtime.recentDeliveries.delete(runtime.recentDeliveries.values().next().value!)
      store.applyMessageRecalled(message, myId, formatConversationPreview)
      return
    }
    if (message.clientId && message.senderId === String(myId)) {
      delivery.confirm(message.clientId)
      if (store.replacePendingMessage(message, myId, formatFallbackUserName, formatConversationPreview)) return
    }
    if (runtime.recentDeliveries.has(message.id)) return
    runtime.recentDeliveries.add(message.id)
    if (runtime.recentDeliveries.size > 2048) runtime.recentDeliveries.delete(runtime.recentDeliveries.values().next().value!)
    const reading = document.visibilityState !== 'hidden'
    if (store.appendIncomingMessage(message, myId) && reading) {
      try { client.ack(message.id) } catch { /* History reconciliation retries the read transition. */ }
    }
    const peerId = message.senderId === String(myId) ? message.receiverId : message.senderId
    const lastId = store.conversations.find(row => row.otherUserId === peerId)?.lastMessageId
    if (lastId && BigInt(message.id) <= BigInt(lastId)) {
      scheduleInboxRefresh()
      return
    }
    runtime.unreadRequest++
    store.upsertConversationFromMessage(message, myId, reading, formatFallbackUserName, formatConversationPreview)
  }

  function scheduleInboxRefresh() {
    if (runtime.refreshTimer !== null) return
    runtime.refreshTimer = setTimeout(() => {
      runtime.refreshTimer = null
      void Promise.all([loadConversations(), refreshUnreadTotal()])
    }, 150)
  }

  function attachSubscriptions(client: MessageSocketClient, reconcile: boolean) {
    const id = auth.currentUser.value?.id
    if (!id) return
    try { runtime.messagesSub?.unsubscribe() } catch { /* noop */ }
    try { runtime.readSub?.unsubscribe() } catch { /* noop */ }
    try { runtime.readBulkSub?.unsubscribe() } catch { /* noop */ }
    try { runtime.notificationsSub?.unsubscribe() } catch { /* noop */ }
    try { runtime.errorsSub?.unsubscribe() } catch { /* noop */ }
    const generation = ++runtime.subscriptionGeneration
    const peerId = store.activeOtherUserId
    const anchor = store.activeMessages.findLast(message => isValidId(message.id))?.id
    runtime.messagesSub = client.subscribeMessages((message) => {
      if (generation === runtime.subscriptionGeneration) handleIncomingMessage(message, id, client)
    }, () => {
      if (generation !== runtime.subscriptionGeneration) return
      store.connected = true
      if (reconcile || runtime.readyPromise || store.initializedUserId) void Promise.all([loadConversations(), refreshUnreadTotal()])
      const visiblePeer = store.activeOtherUserId
      if (visiblePeer) void loadHistory(visiblePeer, visiblePeer === peerId ? anchor : undefined)
    })
    runtime.readSub = client.subscribeRead(messageId => store.markMessageRead(messageId))
    runtime.readBulkSub = client.subscribeReadBulk((receipt) => {
      store.markConversationReadThrough(receipt.readerId, receipt.readThroughId)
    })
    runtime.notificationsSub = client.subscribeNotifications?.((item) => {
      if (generation !== runtime.subscriptionGeneration) return
      const dedupeKey = `notif:${item.id}`
      if (runtime.recentDeliveries.has(dedupeKey)) return
      runtime.recentDeliveries.add(dedupeKey)
      if (runtime.recentDeliveries.size > 2048) runtime.recentDeliveries.delete(runtime.recentDeliveries.values().next().value!)
      if (!item.read) {
        store.notificationUnreadTotal += 1
      }
      for (const listener of Array.from(runtime.notificationListeners)) {
        try { listener(item) } catch { /* ignore listener error */ }
      }
    }) ?? null
    runtime.errorsSub = client.subscribeErrors?.((err) => {
      if (generation !== runtime.subscriptionGeneration) return
      const message = err.message.startsWith('api.message.') ? t(err.message) : err.message
      delivery.reject(err.clientId, message)
      feedback.error(message)
    }) ?? null
  }

  async function connect() {
    if (typeof window === 'undefined' || !currentAccountId()) return
    if (runtime.connectingPromise) return runtime.connectingPromise
    if (runtime.client?.isConnected() && store.connected) return

    const client = ensureClient()
    const epoch = runtime.accountEpoch
    runtime.unsubscribeConnection?.()
    let wasReady = false
    const offReady = client.onReady(() => {
      if (epoch !== runtime.accountEpoch || client !== runtime.client) return
      attachSubscriptions(client, wasReady)
      wasReady = true
    })
    const offClose = client.onClose(() => {
      if (epoch === runtime.accountEpoch && client === runtime.client) {
        runtime.subscriptionGeneration++
        store.connected = false
      }
    })
    runtime.unsubscribeConnection = () => { offReady(); offClose() }
    const pending = client.connect()
      .catch(() => {
        if (epoch === runtime.accountEpoch && client === runtime.client) store.connected = false
      })
      .finally(() => {
        if (runtime.connectingPromise === pending) runtime.connectingPromise = null
      })
    runtime.connectingPromise = pending
    return runtime.connectingPromise
  }

  async function disconnect() {
    runtime.accountEpoch += 1
    runtime.subscriptionGeneration++
    runtime.unreadRequest++
    for (const timer of runtime.sends.values()) clearTimeout(timer)
    runtime.sends.clear()
    clearTimeout(runtime.refreshTimer ?? undefined)
    runtime.refreshTimer = null
    runtime.localSends.clear()
    runtime.recentDeliveries.clear()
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
    const inboxRevision = runtime.inboxRevision
    const page = append ? store.conversationPage + 1 : 0
    store.pending = true
    store.error = null
    try {
      const fresh = (await fetchConversations(buildServiceOptions(), page)).map(item => ({
        ...item,
        lastMessage: formatRestConversationPreview(item, accountId)
      }))
      if (epoch !== runtime.accountEpoch || accountId !== currentAccountId()
        || requestToken !== runtime.conversationLoadToken) return
      if (inboxRevision !== runtime.inboxRevision) scheduleInboxRefresh()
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
      store.notificationUnreadTotal = 0
      return
    }
    const epoch = runtime.accountEpoch
    const request = ++runtime.unreadRequest
    const serviceOpts = buildServiceOptions()
    try {
      const [chatTotal, notifTotal] = await Promise.all([
        fetchUnreadTotal(serviceOpts),
        fetchNotificationUnreadTotal({
          apiBase: serviceOpts.apiBase,
          fetcher: serviceOpts.fetcher
        }).catch(() => store.notificationUnreadTotal)
      ])
      if (epoch === runtime.accountEpoch && accountId === currentAccountId() && request === runtime.unreadRequest) {
        store.unreadTotal = chatTotal
        store.notificationUnreadTotal = notifTotal
      }
    } catch (error) {
      if (epoch === runtime.accountEpoch && accountId === currentAccountId()) store.error = error
    }
  }

  function onIncomingNotification(listener: (item: NotificationItem) => void): () => void {
    runtime.notificationListeners.add(listener)
    return () => { runtime.notificationListeners.delete(listener) }
  }

  async function openConversation(otherUserId: ApiId) {
    const normalizedOtherUserId = normalizeId(otherUserId, 'other user id')
    if (store.activeOtherUserId === normalizedOtherUserId && (store.activePending || !store.activeError)) return
    if (store.activeOtherUserId !== normalizedOtherUserId) {
      runtime.earlierLoadToken++
      store.activeLoadingMore = false
      store.activeOtherUserId = normalizedOtherUserId
      store.activeMessages = [...runtime.localSends.values()].filter(message => message.receiverId === normalizedOtherUserId)
      store.activeHasMore = false
    }
    await loadHistory(normalizedOtherUserId)
  }

  async function loadHistory(peerId: string, anchor?: string) {
    const account = currentAccountId()
    if (!account) return
    const epoch = runtime.accountEpoch
    const token = ++runtime.historyLoadToken
    const current = () => epoch === runtime.accountEpoch && token === runtime.historyLoadToken
      && account === currentAccountId() && peerId === store.activeOtherUserId
    store.activePending = true
    store.activeError = null
    try {
      const history: ChatMessageDTO[] = []
      let beforeId: string | undefined
      let fetchedOldest: string | undefined
      let hasMore: boolean
      do {
        const page = await fetchHistory({ withUserId: peerId, beforeId, page: 0, size: beforeId ? 100 : 30 }, buildServiceOptions())
        if (!current()) return
        history.push(...page.list)
        hasMore = page.hasMore
        const oldest = page.list[0]?.id
        if (oldest) fetchedOldest = oldest
        if (!anchor || !hasMore || !oldest || BigInt(oldest) <= BigInt(anchor)) break
        if (beforeId && BigInt(oldest) >= BigInt(beforeId)) throw new Error('Message history cursor did not advance')
        beforeId = oldest
      } while (hasMore)
      for (const row of history) {
        if (row.senderId === account && row.clientId) {
          delivery.confirm(row.clientId)
        }
      }
      const previousOldest = store.activeMessages.find(row => isValidId(row.id))?.id
      store.activeMessages = mergeMessageHistory(history, store.activeMessages)
      if (!previousOldest || !fetchedOldest || BigInt(fetchedOldest) <= BigInt(previousOldest)) store.activeHasMore = hasMore
      await nextTick()
      if (!current()) return
      const throughId = store.activeMessages.findLast(row => row.senderId === peerId && isValidId(row.id))?.id
      if (throughId && document.visibilityState !== 'hidden') {
        const updated = await markConversationAsRead(peerId, throughId, buildServiceOptions())
        if (!current()) return
        const target = store.conversations.find(row => row.otherUserId === peerId)
        // A different tab may already have acknowledged some of our cached unread rows.
        if (target && target.unreadCount > updated) scheduleInboxRefresh()
        if (target && updated) {
          runtime.inboxRevision++
          const drop = Math.min(target.unreadCount, updated)
          target.unreadCount -= drop
          store.unreadTotal = Math.max(0, store.unreadTotal - drop)
        }
      }
    } catch (error) {
      if (current()) store.activeError = error
    } finally {
      if (current()) store.activePending = false
    }
  }

  async function reconcileVisibleConversation() {
    const peer = store.activeOtherUserId
    if (peer && document.visibilityState !== 'hidden') {
      await loadHistory(peer, store.activeMessages.findLast(row => isValidId(row.id))?.id)
    }
  }

  async function loadEarlierMessages() {
    const otherUserId = store.activeOtherUserId
    const accountId = currentAccountId()
    const beforeId = store.activeMessages.find(message => isValidId(message.id))?.id
    if (!accountId || !otherUserId || !beforeId || !store.activeHasMore || store.activeLoadingMore) return
    const epoch = runtime.accountEpoch
    const token = ++runtime.earlierLoadToken
    const current = () => epoch === runtime.accountEpoch && accountId === currentAccountId()
      && token === runtime.earlierLoadToken && otherUserId === store.activeOtherUserId
    store.activeLoadingMore = true
    store.activeError = null
    try {
      const page = await fetchHistory({ withUserId: otherUserId, beforeId, page: 0, size: 30 }, buildServiceOptions())
      if (!current()) return
      store.activeMessages = mergeMessageHistory(page.list, store.activeMessages)
      store.activeHasMore = page.hasMore
    } catch (error) {
      if (current()) store.activeError = error
    } finally {
      if (current()) store.activeLoadingMore = false
    }
  }

  function closeConversation() {
    runtime.historyLoadToken += 1
    runtime.earlierLoadToken++
    store.activeOtherUserId = null
    store.activeMessages = []
    store.activePending = store.activeLoadingMore = store.activeHasMore = false
    store.activeError = null
  }

  async function recallMessage(messageId: ApiId): Promise<ChatMessageDTO> {
    const accountId = currentAccountId()
    if (!accountId) throw new Error(t('common.errors.notLoggedInCannotSendMessage'))
    const recalled = await recallMessageApi(messageId, buildServiceOptions())
    runtime.inboxRevision++
    store.applyMessageRecalled(recalled, accountId, formatConversationPreview)
    return recalled
  }

  async function hideConversation(otherUserId: ApiId): Promise<void> {
    const accountId = currentAccountId()
    if (!accountId) throw new Error(t('common.errors.notLoggedInCannotSendMessage'))
    const normalizedOtherUserId = normalizeId(otherUserId, 'other user id')
    await hideConversationApi(normalizedOtherUserId, buildServiceOptions())
    runtime.inboxRevision++
    runtime.unreadRequest++
    if (store.activeOtherUserId === normalizedOtherUserId) {
      runtime.historyLoadToken += 1
      runtime.earlierLoadToken++
    }
    store.removeConversation(normalizedOtherUserId)
  }

  function seedConversation(
    otherUserId: ApiId,
    displayName?: string,
    avatar?: string | null,
    options?: { replacePlaceholder?: boolean }
  ) {
    const normalizedOtherUserId = normalizeId(otherUserId, 'other user id')
    const existing = store.conversations.find(c => c.otherUserId === normalizedOtherUserId)
    const fallbackName = formatFallbackUserName(normalizedOtherUserId)
    const trimmedName = displayName?.trim()
    if (existing) {
      const hasPlaceholderName = !existing.otherUserName
        || existing.otherUserName === fallbackName
        || existing.otherUserName === `用户 ${normalizedOtherUserId}`
        || existing.otherUserName === `User ${normalizedOtherUserId}`
      const isPlaceholderRow = !existing.lastMessage && !existing.lastMessageId && existing.unreadCount === 0
      const shouldUpdateName = Boolean(trimmedName)
        && (hasPlaceholderName || (Boolean(options?.replacePlaceholder) && isPlaceholderRow))
      const shouldUpdateAvatar = Boolean(avatar)
        && (!existing.otherUserAvatar || (Boolean(options?.replacePlaceholder) && isPlaceholderRow))
      if (shouldUpdateName || shouldUpdateAvatar) {
        store.conversations = store.conversations.map(c => c.otherUserId === normalizedOtherUserId
          ? {
              ...c,
              ...(shouldUpdateName ? { otherUserName: trimmedName } : {}),
              ...(shouldUpdateAvatar ? { otherUserAvatar: avatar! } : {})
            }
          : c)
      }
      return
    }
    store.conversations = [{
      otherUserId: normalizedOtherUserId,
      otherUserName: trimmedName || fallbackName,
      otherUserAvatar: avatar || '',
      lastMessage: '',
      time: new Date().toISOString(),
      unreadCount: 0
    }, ...store.conversations]
  }

  async function ensureReady() {
    if (typeof window === 'undefined') return
    const accountId = currentAccountId()
    if (!accountId) return
    if (store.initializedUserId === accountId && !store.error) {
      void connect()
      return
    }
    if (runtime.readyPromise && runtime.readyUserId === accountId) return runtime.readyPromise

    if (store.initializedUserId && store.initializedUserId !== accountId) {
      await disconnect()
      store.resetForAccount()
    }
    const epoch = runtime.accountEpoch
    runtime.readyUserId = accountId
    const promise = (async () => {
      // The REST inbox is available while STOMP negotiates its ticket or reconnects.
      void connect()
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
    totalUnread: computed(() => store.totalUnread),
    hasAnyUnread: computed(() => store.hasAnyUnread),
    onIncomingNotification,
    connect,
    disconnect,
    loadConversations,
    refreshUnreadTotal,
    openConversation,
    loadEarlierMessages,
    closeConversation,
    seedConversation,
    sendMessage: delivery.sendMessage,
    retryMessage: delivery.retryMessage,
    recallMessage,
    hideConversation,
    reconcileVisibleConversation,
    ensureReady,
    clearMessageCenter
  }
}
