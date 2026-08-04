import { describe, expect, it } from 'vitest'
import { formatMessageTime, parseMessageDate } from '../../app/utils/message-time'

describe('message time formatting', () => {
  it('interprets backend LocalDateTime values in the business timezone', () => {
    const now = new Date('2026-08-04T02:00:00.000Z') // 10:00 in UTC+08:00

    expect(formatMessageTime('2026-08-04T09:05:00', now)).toBe('09:05')
    expect(formatMessageTime('2026-08-03T23:30:00', now)).toBe('08-03')
  })

  it('honors an explicit offset when the backend sends one', () => {
    expect(parseMessageDate('2026-08-04T09:05:00+08:00')?.toISOString()).toBe('2026-08-04T01:05:00.000Z')
  })
})
