import { effectScope } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { resetNuxtImportMocks } from '#imports'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { useNotifications } from '../../app/composables/message/useNotifications'
import { useMessageCenterStore } from '../../app/stores/messageCenter'
import type {
  MarkAllNotificationsReadOptions,
  NotificationCategory,
  NotificationItem,
  NotificationPage,
  NotificationServiceOptions
} from '../../app/features/message/api/notifications'

type IncomingListener = (item: NotificationItem) => void
const incomingListeners = new Set<IncomingListener>()

const api = vi.hoisted(() => ({
  fetchNotifications: vi.fn<(request?: { cursor?: string, size?: number, category?: NotificationCategory }, options?: NotificationServiceOptions) => Promise<NotificationPage>>(),
  markNotificationRead: vi.fn<(id: string, options?: NotificationServiceOptions) => Promise<void>>(),
  markAllNotificationsRead: vi.fn<(options?: MarkAllNotificationsReadOptions) => Promise<void>>()
}))
vi.mock('../../app/features/message/api/notifications', () => api)
vi.mock('../../app/composables/message/useMessageCenter', () => ({
  useMessageCenter: () => ({
    onIncomingNotification(listener: IncomingListener) {
      incomingListeners.add(listener)
      return () => { incomingListeners.delete(listener) }
    }
  })
}))

function notice(id: string, actorId: string | null = null, read = false): NotificationItem {
  return {
    id,
    type: actorId == null ? 'ORDER_SHIPPED' : 'FORUM_REPLY',
    actorId,
    actorName: actorId == null ? null : `User ${actorId}`,
    actorAvatar: null,
    targetType: actorId == null ? 'ORDER' : 'TOPIC',
    targetId: '8',
    payload: {},
    read,
    createdAt: '2026-11-06T00:00:00Z'
  }
}

function page(id: string, more = false, extras: Partial<NotificationPage> = {}): NotificationPage {
  return {
    list: [notice(id, null, false)],
    unreadCount: 1,
    nextCursor: more ? id : null,
    hasMore: more,
    ...extras
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

beforeEach(() => {
  setActivePinia(createPinia())
  resetNuxtImportMocks()
  incomingListeners.clear()
  Object.values(api).forEach(mock => mock.mockReset())
})

it('clears private notices on session change and discards the previous account response', async () => {
  const scope = effectScope()
  const state = scope.run(useNotifications)!
  const delayed = deferred<NotificationPage>()
  api.fetchNotifications.mockResolvedValueOnce(page('1', true)).mockReturnValueOnce(delayed.promise).mockResolvedValueOnce(page('3'))
  try {
    await state.load()
    const old = state.loadMore()
    const signal = api.fetchNotifications.mock.calls[1]![1]!.signal!
    useAuthSession().invalidateSession()
    expect(state.items.value).toEqual([])
    expect(signal.aborted).toBe(true)
    await state.load()
    delayed.resolve(page('2'))
    await old
    expect(state.items.value.map(item => item.id)).toEqual(['3'])
    expect(state.unreadCount.value).toBe(1)
  } finally { scope.stop() }
})

it('retries initial failure and preserves items and cursor with loadMoreError when the next page fails', async () => {
  const scope = effectScope()
  const state = scope.run(useNotifications)!
  api.fetchNotifications.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(page('3', true))
    .mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(page('2'))
  try {
    await state.load()
    expect(state.failed.value).toBe(true)
    expect(state.pending.value).toBe(false)
    await state.load(true)
    expect(state.failed.value).toBe(false)
    await state.loadMore()
    expect(state.loadMoreError.value).toBe(true)
    expect(state.items.value.map(item => item.id)).toEqual(['3'])
    expect(state.hasMore.value).toBe(true)
    expect(state.loadingMore.value).toBe(false)
    await state.loadMore()
    expect(api.fetchNotifications.mock.calls[3]![0]).toEqual({ cursor: '3', category: 'system' })
    expect(state.loadMoreError.value).toBe(false)
    expect(state.items.value.map(item => item.id)).toEqual(['3', '2'])
  } finally { scope.stop() }
})

it.each(['one', 'all'] as const)('a %s read action prevents an older refresh from resurrecting unread state', async (mode) => {
  const scope = effectScope()
  const state = scope.run(useNotifications)!
  const delayed = deferred<NotificationPage>()
  api.fetchNotifications.mockResolvedValueOnce(page('1')).mockReturnValueOnce(delayed.promise)
  try {
    await state.load()
    const old = state.load(true)
    if (mode === 'one') await state.markRead(state.items.value[0]!)
    else await state.markAll()
    delayed.resolve(page('1'))
    await old
    expect(state.items.value[0]?.read).toBe(true)
    expect(state.unreadCount.value).toBe(0)
    expect(state.pending.value).toBe(false)
  } finally { scope.stop() }
})

it('failed writes after logout do not reload notices using the replacement session', async () => {
  const scope = effectScope()
  const state = scope.run(useNotifications)!
  const delayed = deferred<void>()
  api.fetchNotifications.mockResolvedValue(page('1'))
  api.markNotificationRead.mockReturnValue(delayed.promise)
  try {
    await state.load()
    const item = state.items.value[0]!
    const write = state.markRead(item)
    useAuthSession().invalidateSession()
    delayed.reject(new Error('old write failed'))
    await write
    await state.markRead(item)
    expect(api.fetchNotifications).toHaveBeenCalledTimes(1)
    expect(api.markNotificationRead).toHaveBeenCalledTimes(1)
    expect(state.items.value).toEqual([])
  } finally { scope.stop() }
})

it('disposal aborts and discards pending notification responses', async () => {
  const scope = effectScope()
  const state = scope.run(useNotifications)!
  const delayed = deferred<NotificationPage>()
  api.fetchNotifications.mockReturnValue(delayed.promise)
  const pending = state.load()
  scope.stop()
  expect(api.fetchNotifications.mock.calls[0]![1]!.signal!.aborted).toBe(true)
  delayed.resolve(page('1'))
  await pending
  expect(state.items.value).toEqual([])
})

it('maintains separate streams, cursors, unread counts, and scoped mark-all-read for system and interactions', async () => {
  const scope = effectScope()
  const state = scope.run(useNotifications)!
  const centerStore = useMessageCenterStore()

  api.fetchNotifications
    .mockResolvedValueOnce({
      list: [notice('sys-1', null, false)],
      nextCursor: 'sys-1',
      hasMore: true,
      unreadCount: 5,
      systemUnreadCount: 2,
      interactionsUnreadCount: 3
    })
    .mockResolvedValueOnce({
      list: [notice('int-1', '42', false)],
      nextCursor: 'int-1',
      hasMore: true,
      unreadCount: 5,
      systemUnreadCount: 2,
      interactionsUnreadCount: 3
    })
    .mockResolvedValueOnce({
      list: [notice('int-2', '43', false)],
      nextCursor: null,
      hasMore: false,
      unreadCount: 5,
      systemUnreadCount: 2,
      interactionsUnreadCount: 3
    })
  api.markAllNotificationsRead.mockResolvedValue(undefined)

  try {
    await state.load('system')
    await state.load('interactions')

    expect(state.system.items.value.map(item => item.id)).toEqual(['sys-1'])
    expect(state.interactions.items.value.map(item => item.id)).toEqual(['int-1'])
    expect(state.systemUnreadCount.value).toBe(2)
    expect(state.interactionsUnreadCount.value).toBe(3)
    expect(centerStore.notificationUnreadTotal).toBe(5)

    // Paginating interactions uses interactions cursor and leaves system untouched
    await state.loadMore('interactions')
    expect(api.fetchNotifications).toHaveBeenLastCalledWith(
      { cursor: 'int-1', category: 'interactions' },
      expect.any(Object)
    )
    expect(state.interactions.items.value.map(item => item.id)).toEqual(['int-1', 'int-2'])
    expect(state.system.items.value.map(item => item.id)).toEqual(['sys-1'])
    expect(state.system.hasMore.value).toBe(true)
    expect(state.interactions.hasMore.value).toBe(false)

    // Scoped mark-all-read clears only system and preserves interactions unread state
    await state.markAll('system')
    expect(api.markAllNotificationsRead).toHaveBeenCalledWith(
      expect.objectContaining({ category: 'system' })
    )
    expect(state.systemUnreadCount.value).toBe(0)
    expect(state.system.items.value[0]?.read).toBe(true)
    expect(state.interactionsUnreadCount.value).toBe(3)
    expect(state.interactions.items.value[0]?.read).toBe(false)
    expect(centerStore.notificationUnreadTotal).toBe(3)
  } finally { scope.stop() }
})

it('routes real-time incoming notifications by actorId and decrements both category and global unread on markRead', async () => {
  const scope = effectScope()
  const state = scope.run(useNotifications)!
  const centerStore = useMessageCenterStore()

  api.fetchNotifications.mockResolvedValueOnce({
    list: [notice('sys-1', null, false)],
    nextCursor: null,
    hasMore: false,
    unreadCount: 1,
    systemUnreadCount: 1,
    interactionsUnreadCount: 0
  })
  api.markNotificationRead.mockResolvedValue(undefined)

  try {
    await state.load('system')
    expect(state.systemUnreadCount.value).toBe(1)
    expect(state.interactionsUnreadCount.value).toBe(0)
    expect(centerStore.notificationUnreadTotal).toBe(1)

    // Real-time interaction notification routes only into interactions
    const incomingInteraction = notice('int-live', '77', false)
    centerStore.notificationUnreadTotal += 1
    incomingListeners.forEach(listener => listener(incomingInteraction))

    expect(state.interactions.items.value.map(item => item.id)).toEqual(['int-live'])
    expect(state.interactionsUnreadCount.value).toBe(1)
    expect(state.system.items.value.map(item => item.id)).toEqual(['sys-1'])
    expect(state.systemUnreadCount.value).toBe(1)

    // Real-time system notification routes only into system
    const incomingSystem = notice('sys-live', null, false)
    centerStore.notificationUnreadTotal += 1
    incomingListeners.forEach(listener => listener(incomingSystem))

    expect(state.system.items.value.map(item => item.id)).toEqual(['sys-live', 'sys-1'])
    expect(state.systemUnreadCount.value).toBe(2)
    expect(state.interactionsUnreadCount.value).toBe(1)
    expect(centerStore.notificationUnreadTotal).toBe(3)

    // Marking one interaction notification read decrements interactions unread and global unread
    await state.markRead(incomingInteraction)
    expect(state.interactions.items.value[0]?.read).toBe(true)
    expect(state.interactionsUnreadCount.value).toBe(0)
    expect(state.repliesUnreadCount.value).toBe(0)
    expect(state.systemUnreadCount.value).toBe(2)
    expect(centerStore.notificationUnreadTotal).toBe(2)
  } finally { scope.stop() }
})

it('maintains interaction sub-category streams, per-chip unread counts, and scoped mark-all-read', async () => {
  const scope = effectScope()
  const state = scope.run(useNotifications)!
  const centerStore = useMessageCenterStore()

  const likeNotice: NotificationItem = {
    ...notice('like-1', '55', false),
    type: 'FORUM_REPLY_LIKE'
  }
  const replyNotice: NotificationItem = {
    ...notice('reply-1', '56', false),
    type: 'FORUM_REPLY'
  }

  api.fetchNotifications
    .mockResolvedValueOnce({
      list: [replyNotice, likeNotice],
      nextCursor: null,
      hasMore: false,
      unreadCount: 6,
      systemUnreadCount: 1,
      interactionsUnreadCount: 5,
      repliesUnreadCount: 2,
      mentionsUnreadCount: 1,
      likesUnreadCount: 2
    })
    .mockResolvedValueOnce({
      list: [likeNotice],
      nextCursor: 'like-1',
      hasMore: true,
      unreadCount: 6,
      systemUnreadCount: 1,
      interactionsUnreadCount: 5,
      repliesUnreadCount: 2,
      mentionsUnreadCount: 1,
      likesUnreadCount: 2
    })
  api.markAllNotificationsRead.mockResolvedValue(undefined)

  try {
    await state.load('interactions')
    expect(state.repliesUnreadCount.value).toBe(2)
    expect(state.mentionsUnreadCount.value).toBe(1)
    expect(state.likesUnreadCount.value).toBe(2)
    expect(state.unreadCount.value).toBe(6)

    await state.load('likes')
    expect(api.fetchNotifications).toHaveBeenLastCalledWith(
      { category: 'likes' },
      expect.any(Object)
    )
    expect(state.likes.items.value.map(item => item.id)).toEqual(['like-1'])

    // Scoped mark-all-read on likes clears likes and decrements interactions & total without clearing replies/mentions/system
    await state.markAll('likes')
    expect(api.markAllNotificationsRead).toHaveBeenCalledWith(
      expect.objectContaining({ category: 'likes' })
    )
    expect(state.likesUnreadCount.value).toBe(0)
    expect(state.likes.items.value[0]?.read).toBe(true)
    expect(state.interactionsUnreadCount.value).toBe(3)
    expect(state.repliesUnreadCount.value).toBe(2)
    expect(state.mentionsUnreadCount.value).toBe(1)
    expect(state.systemUnreadCount.value).toBe(1)
    expect(centerStore.notificationUnreadTotal).toBe(4)
    expect(state.interactions.items.value.find(item => item.id === 'like-1')?.read).toBe(true)
    expect(state.interactions.items.value.find(item => item.id === 'reply-1')?.read).toBe(false)
  } finally { scope.stop() }
})

it('routes live ARTICLE_LIKE and ARTICLE_COMMENT_LIKE notifications into interactions and likes streams and syncs optimistic unread counts', async () => {
  const scope = effectScope()
  const state = scope.run(useNotifications)!
  const centerStore = useMessageCenterStore()

  api.fetchNotifications.mockResolvedValueOnce({
    list: [],
    nextCursor: null,
    hasMore: false,
    unreadCount: 0,
    systemUnreadCount: 0,
    interactionsUnreadCount: 0,
    repliesUnreadCount: 0,
    mentionsUnreadCount: 0,
    likesUnreadCount: 0
  })
  api.markNotificationRead.mockResolvedValue(undefined)
  api.markAllNotificationsRead.mockResolvedValue(undefined)

  try {
    await state.load('interactions')

    const articleLike: NotificationItem = {
      ...notice('art-like-1', '61', false),
      type: 'ARTICLE_LIKE',
      targetType: 'ARTICLE',
      targetId: '101',
      payload: { articleTitle: 'Summer Sketch', articleType: 'GALLERY' }
    }
    const commentLike: NotificationItem = {
      ...notice('art-comment-like-1', '62', false),
      type: 'ARTICLE_COMMENT_LIKE',
      targetType: 'ARTICLE',
      targetId: '101',
      payload: { articleTitle: 'Summer Sketch', articleType: 'GALLERY', commentId: '501', excerpt: 'Great work!' }
    }

    centerStore.notificationUnreadTotal += 1
    incomingListeners.forEach(listener => listener(articleLike))
    centerStore.notificationUnreadTotal += 1
    incomingListeners.forEach(listener => listener(commentLike))

    expect(state.likes.items.value.map(item => item.id)).toEqual(['art-comment-like-1', 'art-like-1'])
    expect(state.interactions.items.value.map(item => item.id)).toEqual(['art-comment-like-1', 'art-like-1'])
    expect(state.likesUnreadCount.value).toBe(2)
    expect(state.interactionsUnreadCount.value).toBe(2)
    expect(state.repliesUnreadCount.value).toBe(0)
    expect(state.mentionsUnreadCount.value).toBe(0)
    expect(centerStore.notificationUnreadTotal).toBe(2)

    // Marking ARTICLE_LIKE read decrements likes, interactions, and global unread counts
    await state.markRead(articleLike)
    expect(state.likes.items.value.find(item => item.id === 'art-like-1')?.read).toBe(true)
    expect(state.interactions.items.value.find(item => item.id === 'art-like-1')?.read).toBe(true)
    expect(state.likesUnreadCount.value).toBe(1)
    expect(state.interactionsUnreadCount.value).toBe(1)
    expect(centerStore.notificationUnreadTotal).toBe(1)

    // Scoped mark-all-read on likes clears remaining ARTICLE_COMMENT_LIKE in both likes and interactions
    await state.markAll('likes')
    expect(state.likes.items.value.find(item => item.id === 'art-comment-like-1')?.read).toBe(true)
    expect(state.interactions.items.value.find(item => item.id === 'art-comment-like-1')?.read).toBe(true)
    expect(state.likesUnreadCount.value).toBe(0)
    expect(state.interactionsUnreadCount.value).toBe(0)
    expect(centerStore.notificationUnreadTotal).toBe(0)
  } finally { scope.stop() }
})
