import {
  fetchNotificationPreferences,
  fetchNotifications,
  fetchNotificationUnreadCount,
  markAllNotificationsRead,
  updateNotificationPreferences,
  type NotificationCategory
} from '../../app/features/message/api/notifications'
import type { Fetcher, FetchOptions } from '../../app/services/http'

describe('notifications API category support and unread decoding', () => {
  it.each(['all', 'system', 'interactions', 'replies', 'mentions', 'likes'] as const)(
    'forwards category=%s on fetchNotifications and decodes per-category unread counts',
    async (category: NotificationCategory) => {
      const fetcher = vi.fn(async (_url: string, _options?: FetchOptions) => ({
        data: {
          list: [
            {
              id: '101',
              type: category === 'system' ? 'ORDER_SHIPPED' : 'FORUM_REPLY',
              actorId: category === 'system' ? null : '22',
              actorName: category === 'system' ? null : 'Bob',
              actorAvatar: null,
              targetType: category === 'system' ? 'ORDER' : 'TOPIC',
              targetId: '5',
              payload: {},
              read: false,
              createdAt: '2026-11-06T00:00:00Z'
            }
          ],
          nextCursor: '101',
          hasMore: true,
          unreadCount: 9,
          systemUnreadCount: 2,
          interactionsUnreadCount: 7,
          repliesUnreadCount: 3,
          mentionsUnreadCount: 1,
          likesUnreadCount: 3
        }
      }))

      const page = await fetchNotifications(
        { cursor: '200', size: 20, category },
        { fetcher: fetcher as unknown as Fetcher }
      )

      expect(fetcher).toHaveBeenCalledWith(
        '/api/v1/messages/notifications',
        expect.objectContaining({
          query: { cursor: '200', size: 20, category }
        })
      )
      expect(page.unreadCount).toBe(9)
      expect(page.systemUnreadCount).toBe(2)
      expect(page.interactionsUnreadCount).toBe(7)
      expect(page.repliesUnreadCount).toBe(3)
      expect(page.mentionsUnreadCount).toBe(1)
      expect(page.likesUnreadCount).toBe(3)
      expect(page.nextCursor).toBe('101')
      expect(page.hasMore).toBe(true)
    }
  )

  it('safely falls back when systemUnreadCount and interactionsUnreadCount are omitted', async () => {
    const fetcher = vi.fn(async () => ({
      data: {
        list: [
          {
            id: '1',
            type: 'ORDER_SHIPPED',
            actorId: null,
            actorName: null,
            actorAvatar: null,
            targetType: 'ORDER',
            targetId: '1',
            payload: {},
            read: false,
            createdAt: '2026-11-06T00:00:00Z'
          },
          {
            id: '2',
            type: 'FORUM_REPLY',
            actorId: '99',
            actorName: 'Alice',
            actorAvatar: null,
            targetType: 'TOPIC',
            targetId: '2',
            payload: {},
            read: false,
            createdAt: '2026-11-06T00:00:00Z'
          }
        ],
        nextCursor: null,
        hasMore: false,
        unreadCount: 4
      }
    }))

    const page = await fetchNotifications({}, { fetcher: fetcher as unknown as Fetcher })

    expect(page.unreadCount).toBe(4)
    expect(page.systemUnreadCount).toBe(1)
    expect(page.interactionsUnreadCount).toBe(3)
  })

  it('forwards optional category query on markAllNotificationsRead and omits it when unspecified', async () => {
    const fetcher = vi.fn(async (_url: string, _options?: FetchOptions) => ({
      data: { updated: 3 }
    }))

    await markAllNotificationsRead({
      category: 'system',
      fetcher: fetcher as unknown as Fetcher
    })
    expect(fetcher).toHaveBeenLastCalledWith(
      '/api/v1/messages/notifications/read',
      expect.objectContaining({
        method: 'POST',
        query: { category: 'system' }
      })
    )

    await markAllNotificationsRead({
      fetcher: fetcher as unknown as Fetcher
    })
    const secondOptions = fetcher.mock.calls[1]?.[1]
    expect(secondOptions?.method).toBe('POST')
    expect(secondOptions?.query).toBeUndefined()
  })

  it('decodes split unread counts from fetchNotificationUnreadCount', async () => {
    const fetcher = vi.fn(async (_url: string, _options?: FetchOptions) => ({
      data: {
        total: 11,
        systemUnreadCount: 3,
        interactionsUnreadCount: 8,
        repliesUnreadCount: 4,
        mentionsUnreadCount: 1,
        likesUnreadCount: 3
      }
    }))

    const unread = await fetchNotificationUnreadCount({ fetcher: fetcher as unknown as Fetcher })

    expect(fetcher).toHaveBeenCalledWith(
      '/api/v1/messages/notifications/unread',
      expect.any(Object)
    )
    expect(unread).toEqual({
      total: 11,
      systemUnreadCount: 3,
      interactionsUnreadCount: 8,
      repliesUnreadCount: 4,
      mentionsUnreadCount: 1,
      likesUnreadCount: 3
    })
  })

  it('fetches and updates notification mute preferences via GET/PUT /api/v1/messages/notifications/preferences', async () => {
    const fetcher = vi.fn(async (_url: string, _options?: FetchOptions) => ({
      data: {
        muteReplies: false,
        muteMentions: true,
        muteLikes: true,
        muteSystem: false
      }
    }))

    const loaded = await fetchNotificationPreferences({ fetcher: fetcher as unknown as Fetcher })
    expect(fetcher).toHaveBeenLastCalledWith(
      '/api/v1/messages/notifications/preferences',
      expect.any(Object)
    )
    expect(loaded).toEqual({
      muteReplies: false,
      muteMentions: true,
      muteLikes: true,
      muteSystem: false
    })

    const updated = await updateNotificationPreferences(
      { muteLikes: false, muteSystem: true },
      { fetcher: fetcher as unknown as Fetcher }
    )
    expect(fetcher).toHaveBeenLastCalledWith(
      '/api/v1/messages/notifications/preferences',
      expect.objectContaining({
        method: 'PUT',
        body: { muteLikes: false, muteSystem: true }
      })
    )
    expect(updated).toEqual({
      muteReplies: false,
      muteMentions: true,
      muteLikes: true,
      muteSystem: false
    })
  })
})
