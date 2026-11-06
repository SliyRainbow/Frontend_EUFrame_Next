import { effectScope } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { useNotifications } from '../../app/composables/messaging/useNotifications'
import type { NotificationItem, NotificationPage } from '../../app/services/message/notification-service'

const api = vi.hoisted(() => ({ fetchNotifications: vi.fn(), markNotificationRead: vi.fn(), markAllNotificationsRead: vi.fn() }))
vi.mock('../../app/services/message/notification-service', () => api)

function page(id: string, more = false): NotificationPage {
  return { list: [{ id, type: 'ORDER_SHIPPED', actorId: null, actorName: null, actorAvatar: null,
    targetType: 'ORDER', targetId: '8', payload: {}, read: false, createdAt: '2026-11-06T00:00:00Z' }],
  unreadCount: 1, nextCursor: more ? id : null, hasMore: more }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

beforeEach(() => {
  resetNuxtImportMocks()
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
    const signal = api.fetchNotifications.mock.calls[1]![1].signal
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

it('retries initial failure and preserves the cursor when the next page fails', async () => {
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
    expect(state.items.value.map(item => item.id)).toEqual(['3'])
    expect(state.hasMore.value).toBe(true)
    expect(state.loadingMore.value).toBe(false)
    await state.loadMore()
    expect(api.fetchNotifications.mock.calls[3]![0]).toEqual({ cursor: '3' })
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
    const notice = state.items.value[0]!
    const write = state.markRead(notice)
    useAuthSession().invalidateSession()
    delayed.reject(new Error('old write failed'))
    await write
    await state.markRead(notice as NotificationItem)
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
  expect(api.fetchNotifications.mock.calls[0]![1].signal.aborted).toBe(true)
  delayed.resolve(page('1'))
  await pending
  expect(state.items.value).toEqual([])
})
