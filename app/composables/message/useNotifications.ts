/**
 * 互动通知列表状态：keyset 翻页 + 已读标记（乐观更新）。
 * 首次进入"互动"tab 时加载；未读数随列表响应一并回来。
 */
import { computed, getCurrentScope, onScopeDispose, ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { useMessageCenterStore } from '../../stores/messageCenter'
import { useMessageCenter } from './useMessageCenter'
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem
} from '../../features/message/api/notifications'

export function useNotifications() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const items = ref<NotificationItem[]>([])
  const nextCursor = ref<string | null>(null)
  const hasMore = ref(false)
  const unreadCount = ref(0)
  const loaded = ref(false)
  const pending = ref(false)
  const loadingMore = ref(false)
  const failed = ref(false)
  const { sessionKey } = useAuthSession()
  const centerStore = useMessageCenterStore()
  const center = useMessageCenter()
  const reads = useRequestScope(sessionKey)
  const writes = useRequestScope(sessionKey)
  const stopIncoming = center.onIncomingNotification((incoming) => {
    if (!items.value.some(existing => existing.id === incoming.id)) {
      items.value = [incoming, ...items.value]
    }
    unreadCount.value = centerStore.notificationUnreadTotal
  })
  if (getCurrentScope()) {
    onScopeDispose(stopIncoming)
  }
  watch(sessionKey, () => {
    items.value = []
    nextCursor.value = null
    unreadCount.value = 0
    hasMore.value = loaded.value = pending.value = loadingMore.value = failed.value = false
  }, { flush: 'sync' })

  async function load(force = false) {
    if (pending.value || (loaded.value && !force)) return
    const request = reads.begin(true)
    loadingMore.value = false
    pending.value = true
    failed.value = false
    try {
      const page = await fetchNotifications({}, { apiBase, signal: request.signal })
      if (!request.current()) return
      items.value = page.list
      nextCursor.value = page.nextCursor
      hasMore.value = page.hasMore
      unreadCount.value = page.unreadCount
      centerStore.notificationUnreadTotal = page.unreadCount
      loaded.value = true
    } catch {
      if (request.current()) failed.value = true
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  async function loadMore() {
    if (!hasMore.value || !nextCursor.value || loadingMore.value || pending.value) return
    const request = reads.begin()
    loadingMore.value = true
    try {
      const page = await fetchNotifications({ cursor: nextCursor.value }, { apiBase, signal: request.signal })
      if (!request.current()) return
      items.value = [...items.value, ...page.list]
      nextCursor.value = page.nextCursor
      hasMore.value = page.hasMore
      unreadCount.value = page.unreadCount
      centerStore.notificationUnreadTotal = page.unreadCount
    } catch {
      // Preserve the existing page and cursor so the same button retries.
    } finally {
      if (request.current()) loadingMore.value = false
      request.finish()
    }
  }

  /** 点击即标记已读；旧列表请求不能把已读状态覆盖回来，失败时重新对齐服务端。 */
  async function markRead(notification: NotificationItem) {
    if (!items.value.some(item => item.id === notification.id && !item.read)) return
    const request = writes.begin()
    reads.invalidate()
    pending.value = loadingMore.value = false
    items.value = items.value.map(item => item.id === notification.id ? { ...item, read: true } : item)
    unreadCount.value = Math.max(0, unreadCount.value - 1)
    centerStore.notificationUnreadTotal = unreadCount.value
    try {
      await markNotificationRead(notification.id, { apiBase, signal: request.signal })
    } catch {
      if (request.current()) await load(true)
    } finally { request.finish() }
  }

  async function markAll() {
    if (!unreadCount.value) return
    const request = writes.begin()
    reads.invalidate()
    pending.value = loadingMore.value = false
    items.value = items.value.map(item => ({ ...item, read: true }))
    unreadCount.value = 0
    centerStore.notificationUnreadTotal = 0
    try {
      await markAllNotificationsRead({ apiBase, signal: request.signal })
    } catch {
      if (request.current()) await load(true)
    } finally { request.finish() }
  }

  return {
    items: computed(() => items.value),
    hasMore: computed(() => hasMore.value),
    unreadCount: computed(() => unreadCount.value),
    loaded: computed(() => loaded.value),
    pending: computed(() => pending.value),
    failed: computed(() => failed.value),
    loadingMore: computed(() => loadingMore.value),
    load,
    loadMore,
    markRead,
    markAll
  }
}
