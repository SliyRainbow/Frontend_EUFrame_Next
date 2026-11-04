/**
 * 动态流的相对时间。
 *
 * 「昨天」「今年」按北京时间的日历判断，而不是运行环境的时区——
 * 服务端（可能是 UTC）与浏览器（东八区）必须算出同一个字符串，否则水合不匹配。
 */
import { describeCalendarDay, formatRelativeTime } from '../../app/utils/relative-time'

const messages: Record<string, string> = {
  'common.relativeTime.justNow': '刚刚',
  'common.relativeTime.minutes': '{count}分钟前',
  'common.relativeTime.hours': '{count}小时前',
  'common.relativeTime.yesterday': '昨天 {time}',
  'common.calendarDay.today': '今天',
  'common.calendarDay.yesterday': '昨天'
}
const t = (key: string, values: Record<string, unknown> = {}) =>
  (messages[key] ?? key).replace(/\{(\w+)\}/g, (_, name: string) => String(values[name]))

// 北京时间 2026-09-24 20:30
const NOW = new Date('2026-09-24T12:30:00Z')

describe('formatRelativeTime', () => {
  it('counts minutes and hours within the same business day', () => {
    expect(formatRelativeTime('2026-09-24T12:29:40Z', t, NOW)).toBe('刚刚')
    expect(formatRelativeTime('2026-09-24T12:14:00Z', t, NOW)).toBe('16分钟前')
    expect(formatRelativeTime('2026-09-24T09:30:00Z', t, NOW)).toBe('3小时前')
  })

  it('treats a timestamp from the future (clock skew) as just now', () => {
    expect(formatRelativeTime('2026-09-24T12:35:00Z', t, NOW)).toBe('刚刚')
  })

  it('switches to yesterday at Beijing midnight, not at UTC midnight', () => {
    // 北京时间 09-24 00:10：还是「今天」，即便按 UTC 算它在 09-23
    expect(formatRelativeTime('2026-09-23T16:10:00Z', t, NOW)).toBe('20小时前')
    // 北京时间 09-23 23:50：已经是「昨天」
    expect(formatRelativeTime('2026-09-23T15:50:00Z', t, NOW)).toBe('昨天 23:50')
  })

  it('falls back to month-day within the year and to the full date across years', () => {
    expect(formatRelativeTime('2026-09-01T02:00:00Z', t, NOW)).toBe('09-01')
    expect(formatRelativeTime('2025-12-31T15:00:00Z', t, NOW)).toBe('2025-12-31')
    // 北京时间已经跨进 2026 年
    expect(formatRelativeTime('2025-12-31T16:30:00Z', t, NOW)).toBe('01-01')
  })

  it('returns an empty string for missing or unparseable input', () => {
    expect(formatRelativeTime(null, t, NOW)).toBe('')
    expect(formatRelativeTime('not a date', t, NOW)).toBe('')
  })
})

describe('describeCalendarDay', () => {
  it('groups by the Beijing calendar day and keeps the time of day', () => {
    // 北京时间 09-24 00:10：今天，即便按 UTC 算它在 09-23
    expect(describeCalendarDay('2026-09-23T16:10:00Z', t, NOW)).toEqual({ key: '2026-09-24', label: '今天', time: '00:10' })
    expect(describeCalendarDay('2026-09-23T15:50:00Z', t, NOW)).toEqual({ key: '2026-09-23', label: '昨天', time: '23:50' })
  })

  it('names older days by date and counts the future as today', () => {
    expect(describeCalendarDay('2026-09-01T02:00:00Z', t, NOW)?.label).toBe('09-01')
    expect(describeCalendarDay('2025-12-31T02:00:00Z', t, NOW)?.label).toBe('2025-12-31')
    expect(describeCalendarDay('2026-09-25T02:00:00Z', t, NOW)?.label).toBe('今天')
  })

  it('returns null for missing or unreadable timestamps', () => {
    expect(describeCalendarDay(null, t, NOW)).toBeNull()
    expect(describeCalendarDay('not-a-date', t, NOW)).toBeNull()
  })
})
