/**
 * 站内通知列表状态：按 system / interactions 维护独立 keyset 翻页、分页错误恢复与已读标记（乐观更新）。
 */
import { computed, getCurrentScope, onScopeDispose, ref, watch, type ComputedRef } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { useMessageCenterStore } from '../../stores/messageCenter'
import { useMessageCenter } from './useMessageCenter'
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem,
  type NotificationPage,
  type NotificationStreamCategory
} from '../../features/message/api/notifications'

export interface NotificationStreamView {
  items: ComputedRef<NotificationItem[]>
  nextCursor: ComputedRef<string | null>
  hasMore: ComputedRef<boolean>
  unreadCount: ComputedRef<number>
  loaded: ComputedRef<boolean>
  pending: ComputedRef<boolean>
  failed: ComputedRef<boolean>
  loadingMore: ComputedRef<boolean>
  loadMoreError: ComputedRef<boolean>
  load: (force?: boolean) => Promise<void>
  loadMore: () => Promise<void>
  markAll: () => Promise<void>
}

function categoryOf(item: NotificationItem): NotificationStreamCategory {
  return item.actorId == null ? 'system' : 'interactions'
}

export function useNotifications(defaultCategory: NotificationStreamCategory = 'system') {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const { sessionKey } = useAuthSession()
  const centerStore = useMessageCenterStore()
  const center = useMessageCenter()

  const createStream = () => ({
    items: ref<NotificationItem[]>([]),
    nextCursor: ref<string | null>(null),
    hasMore: ref(false),
    unreadCount: ref(0),
    loaded: ref(false),
    pending: ref(false),
    loadingMore: ref(false),
    failed: ref(false),
    loadMoreError: ref(false),
    reads: useRequestScope(sessionKey),
    writes: useRequestScope(sessionKey)
  })

  const streams = {
    system: createStream(),
    interactions: createStream()
  }

  function syncUnreadCounts(category: NotificationStreamCategory, page: NotificationPage) {
    const totalUnread = Math.max(0, Number(page.unreadCount ?? 0) || 0)
    const hasServerSystem = page.systemUnreadCount != null && Number.isFinite(Number(page.systemUnreadCount))
    const hasServerInteractions = page.interactionsUnreadCount != null && Number.isFinite(Number(page.interactionsUnreadCount))

    if (hasServerSystem) {
      streams.system.unreadCount.value = Math.max(0, Number(page.systemUnreadCount))
    }
    if (hasServerInteractions) {
      streams.interactions.unreadCount.value = Math.max(0, Number(page.interactionsUnreadCount))
    }

    if (!hasServerSystem && !hasServerInteractions) {
      const loadedUnread = streams[category].items.value.filter(item => !item.read).length
      if (category === 'system') {
        streams.system.unreadCount.value = loadedUnread
        streams.interactions.unreadCount.value = Math.max(0, totalUnread - loadedUnread)
      } else {
        streams.interactions.unreadCount.value = Math.max(loadedUnread, totalUnread - streams.system.unreadCount.value)
      }
    } else if (!hasServerSystem) {
      streams.system.unreadCount.value = Math.max(0, totalUnread - streams.interactions.unreadCount.value)
    } else if (!hasServerInteractions) {
      streams.interactions.unreadCount.value = Math.max(0, totalUnread - streams.system.unreadCount.value)
    }

    centerStore.notificationUnreadTotal = totalUnread
  }

  const stopIncoming = center.onIncomingNotification((incoming) => {
    const category = categoryOf(incoming)
    const stream = streams[category]
    if (!stream.items.value.some(existing => existing.id === incoming.id)) {
      stream.items.value = [incoming, ...stream.items.value]
      if (!incoming.read) {
        stream.unreadCount.value += 1
      }
    }
  })
  if (getCurrentScope()) {
    onScopeDispose(stopIncoming)
  }

  watch(sessionKey, () => {
    for (const stream of [streams.system, streams.interactions]) {
      stream.items.value = []
      stream.nextCursor.value = null
      stream.unreadCount.value = 0
      stream.hasMore.value = false
      stream.loaded.value = false
      stream.pending.value = false
      stream.loadingMore.value = false
      stream.failed.value = false
      stream.loadMoreError.value = false
    }
  }, { flush: 'sync' })

  async function load(categoryOrForce?: NotificationStreamCategory | boolean, forceArg = false) {
    const category: NotificationStreamCategory = typeof categoryOrForce === 'string' ? categoryOrForce : defaultCategory
    const force = typeof categoryOrForce === 'boolean' ? categoryOrForce : forceArg
    const stream = streams[category]
    if (stream.pending.value || (stream.loaded.value && !force)) return
    const request = stream.reads.begin(true)
    stream.loadingMore.value = false
    stream.pending.value = true
    try {
      const page = await fetchNotifications({ category }, { apiBase, signal: request.signal })
      if (!request.current()) return
      stream.items.value = page.list
      stream.nextCursor.value = page.nextCursor
      stream.hasMore.value = page.hasMore
      stream.failed.value = false
      stream.loadMoreError.value = false
      stream.loaded.value = true
      syncUnreadCounts(category, page)
    } catch {
      if (request.current()) stream.failed.value = true
    } finally {
      if (request.current()) stream.pending.value = false
      request.finish()
    }
  }

  async function loadMore(category: NotificationStreamCategory = defaultCategory) {
    const stream = streams[category]
    if (!stream.hasMore.value || !stream.nextCursor.value || stream.loadingMore.value || stream.pending.value) return
    const request = stream.reads.begin()
    stream.loadingMore.value = true
    try {
      const page = await fetchNotifications({ cursor: stream.nextCursor.value, category }, { apiBase, signal: request.signal })
      if (!request.current()) return
      const existingIds = new Set(stream.items.value.map(item => item.id))
      stream.items.value = [...stream.items.value, ...page.list.filter(item => !existingIds.has(item.id))]
      stream.nextCursor.value = page.nextCursor
      stream.hasMore.value = page.hasMore
      stream.loadMoreError.value = false
      syncUnreadCounts(category, page)
    } catch {
      if (request.current()) stream.loadMoreError.value = true
    } finally {
      if (request.current()) stream.loadingMore.value = false
      request.finish()
    }
  }

  /** 点击即标记已读；旧列表请求不能把已读状态覆盖回来，失败时重新对齐服务端。 */
  async function markRead(notification: NotificationItem) {
    const category = categoryOf(notification)
    const stream = streams[category]
    if (!stream.items.value.some(item => item.id === notification.id && !item.read)) return
    const request = stream.writes.begin()
    stream.reads.invalidate()
    stream.pending.value = stream.loadingMore.value = false
    stream.items.value = stream.items.value.map(item => item.id === notification.id ? { ...item, read: true } : item)
    stream.unreadCount.value = Math.max(0, stream.unreadCount.value - 1)
    centerStore.notificationUnreadTotal = Math.max(0, centerStore.notificationUnreadTotal - 1)
    try {
      await markNotificationRead(notification.id, { apiBase, signal: request.signal })
    } catch {
      if (request.current()) await load(category, true)
    } finally { request.finish() }
  }

  async function markAll(category: NotificationStreamCategory = defaultCategory) {
    const stream = streams[category]
    if (!stream.unreadCount.value) return
    const cleared = stream.unreadCount.value
    const request = stream.writes.begin()
    stream.reads.invalidate()
    stream.pending.value = stream.loadingMore.value = false
    stream.items.value = stream.items.value.map(item => ({ ...item, read: true }))
    stream.unreadCount.value = 0
    centerStore.notificationUnreadTotal = Math.max(0, centerStore.notificationUnreadTotal - cleared)
    try {
      await markAllNotificationsRead({ apiBase, signal: request.signal, category })
    } catch {
      if (request.current()) await load(category, true)
    } finally { request.finish() }
  }

  function exposeStream(category: NotificationStreamCategory): NotificationStreamView {
    const stream = streams[category]
    return {
      items: computed(() => stream.items.value),
      nextCursor: computed(() => stream.nextCursor.value),
      hasMore: computed(() => stream.hasMore.value),
      unreadCount: computed(() => stream.unreadCount.value),
      loaded: computed(() => stream.loaded.value),
      pending: computed(() => stream.pending.value),
      failed: computed(() => stream.failed.value),
      loadingMore: computed(() => stream.loadingMore.value),
      loadMoreError: computed(() => stream.loadMoreError.value),
      load: (force = false) => load(category, force),
      loadMore: () => loadMore(category),
      markAll: () => markAll(category)
    }
  }

  const system = exposeStream('system')
  const interactions = exposeStream('interactions')
  const fallbackStream = streams[defaultCategory]

  return {
    system,
    interactions,
    systemUnreadCount: system.unreadCount,
    interactionsUnreadCount: interactions.unreadCount,
    items: computed(() => fallbackStream.items.value),
    hasMore: computed(() => fallbackStream.hasMore.value),
    unreadCount: computed(() => streams.system.unreadCount.value + streams.interactions.unreadCount.value),
    loaded: computed(() => fallbackStream.loaded.value),
    pending: computed(() => fallbackStream.pending.value),
    failed: computed(() => fallbackStream.failed.value),
    loadingMore: computed(() => fallbackStream.loadingMore.value),
    loadMoreError: computed(() => fallbackStream.loadMoreError.value),
    load,
    loadMore,
    markRead,
    markAll
  }
}
