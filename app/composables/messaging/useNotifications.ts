/**
 * 互动通知列表状态：keyset 翻页 + 已读标记（乐观更新）。
 * 首次进入"互动"tab 时加载；未读数随列表响应一并回来。
 */
import { computed, ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem
} from '../../services/message/notification-service'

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

  async function load(force = false) {
    if (pending.value || (loaded.value && !force)) return
    pending.value = true
    try {
      const page = await fetchNotifications({}, { apiBase })
      items.value = page.list
      nextCursor.value = page.nextCursor
      hasMore.value = page.hasMore
      unreadCount.value = page.unreadCount
      loaded.value = true
    } finally {
      pending.value = false
    }
  }

  async function loadMore() {
    if (!hasMore.value || !nextCursor.value || loadingMore.value) return
    loadingMore.value = true
    try {
      const page = await fetchNotifications({ cursor: nextCursor.value }, { apiBase })
      items.value = [...items.value, ...page.list]
      nextCursor.value = page.nextCursor
      hasMore.value = page.hasMore
      unreadCount.value = page.unreadCount
    } finally {
      loadingMore.value = false
    }
  }

  /** 点击即标记已读；失败静默（下次列表刷新会纠正）。 */
  async function markRead(notification: NotificationItem) {
    if (notification.read) return
    items.value = items.value.map(item => item.id === notification.id ? { ...item, read: true } : item)
    unreadCount.value = Math.max(0, unreadCount.value - 1)
    try {
      await markNotificationRead(notification.id, { apiBase })
    } catch { /* 乐观更新已生效 */ }
  }

  async function markAll() {
    if (!unreadCount.value) return
    items.value = items.value.map(item => ({ ...item, read: true }))
    unreadCount.value = 0
    try {
      await markAllNotificationsRead({ apiBase })
    } catch { /* 乐观更新已生效 */ }
  }

  return {
    items: computed(() => items.value),
    hasMore: computed(() => hasMore.value),
    unreadCount: computed(() => unreadCount.value),
    loaded: computed(() => loaded.value),
    pending: computed(() => pending.value),
    loadingMore: computed(() => loadingMore.value),
    load,
    loadMore,
    markRead,
    markAll
  }
}
