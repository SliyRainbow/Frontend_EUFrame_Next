/**
 * 全站业务时区日期时间格式化（`app/utils/dateTime.ts`）单元测试：
 * 覆盖 UTC 跨午夜转 `Asia/Shanghai`、所有预设与自定义选项、以及空值与非法值回落策略。
 */
import {
  BUSINESS_TIME_ZONE,
  formatBusinessDate,
  formatBusinessDateTime,
  formatBusinessTimestamp,
  getBusinessDateParts
} from '../../app/utils/dateTime'

describe('business dateTime formatting', () => {
  it('pins Asia/Shanghai across UTC midnight and year boundaries', () => {
    expect(BUSINESS_TIME_ZONE).toBe('Asia/Shanghai')

    // 2026-05-01T16:05:00Z -> 2026-05-02 00:05 in Asia/Shanghai (UTC+8)
    expect(formatBusinessTimestamp('2026-05-01T16:05:00Z', { preset: 'isoDate' })).toBe('2026-05-02')
    expect(formatBusinessTimestamp('2026-05-01T16:05:00Z', { preset: 'isoDateTime' })).toBe('2026-05-02 00:05')

    // 2026-12-31T16:00:00Z -> 2027-01-01 00:00 in Asia/Shanghai (year rollover)
    expect(formatBusinessTimestamp('2026-12-31T16:00:00Z', { preset: 'isoDate' })).toBe('2027-01-01')
    expect(formatBusinessTimestamp('2026-12-31T16:00:00Z', { preset: 'isoDateTime' })).toBe('2027-01-01 00:00')

    // 2026-05-01T15:59:00Z -> still 2026-05-01 23:59 in Asia/Shanghai
    expect(formatBusinessTimestamp('2026-05-01T15:59:00Z', { preset: 'isoDate' })).toBe('2026-05-01')
    expect(formatBusinessTimestamp('2026-05-01T15:59:00Z', { preset: 'isoDateTime' })).toBe('2026-05-01 23:59')
  })

  it('extracts zero-padded business date parts including 00 midnight under h23', () => {
    expect(getBusinessDateParts(new Date('2026-12-31T16:00:00Z'))).toEqual({
      year: '2027',
      month: '01',
      day: '01',
      hour: '00',
      minute: '00'
    })
    expect(getBusinessDateParts(new Date('2026-05-01T16:05:00Z'))).toEqual({
      year: '2026',
      month: '05',
      day: '02',
      hour: '00',
      minute: '05'
    })
    expect(getBusinessDateParts(new Date('2026-05-01T15:59:00Z'))).toEqual({
      year: '2026',
      month: '05',
      day: '01',
      hour: '23',
      minute: '59'
    })
  })

  it('keeps formatBusinessDate and formatBusinessDateTime backward-compatible', () => {
    const iso = '2026-05-01T16:30:00Z' // 2026-05-02 00:30 Asia/Shanghai
    const expectedDate = new Intl.DateTimeFormat('zh-CN', {
      timeZone: BUSINESS_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date(iso))
    const expectedDateTime = new Intl.DateTimeFormat('zh-CN', {
      timeZone: BUSINESS_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).format(new Date(iso))

    expect(formatBusinessDate(iso, 'zh-CN')).toBe(expectedDate)
    expect(formatBusinessDate(iso, '')).toBe(expectedDate)
    expect(formatBusinessDateTime(iso, 'zh-CN')).toBe(expectedDateTime)
    expect(formatBusinessDateTime(iso, '')).toBe(expectedDateTime)

    expect(formatBusinessDate(null, 'zh-CN')).toBe('—')
    expect(formatBusinessDate(undefined, 'en-US', '')).toBe('')
    expect(formatBusinessDate('not-a-date', 'zh-CN', '')).toBe('')
    expect(formatBusinessDateTime(null, 'zh-CN')).toBe('—')
    expect(formatBusinessDateTime('bad-value', 'zh-CN', 'N/A')).toBe('N/A')
  })

  it('supports every named preset with Asia/Shanghai pinned', () => {
    const iso = '2026-05-01T16:30:00Z'
    const date = new Date(iso)

    expect(formatBusinessTimestamp(iso, { locale: 'en-US', preset: 'date' }))
      .toBe(new Intl.DateTimeFormat('en-US', { timeZone: BUSINESS_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date))
    expect(formatBusinessTimestamp(iso, { locale: 'en-US', preset: 'dateTime' }))
      .toBe(new Intl.DateTimeFormat('en-US', { timeZone: BUSINESS_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date))
    expect(formatBusinessTimestamp(iso, { locale: 'zh-CN', preset: 'shortDateTime' }))
      .toBe(new Intl.DateTimeFormat('zh-CN', { timeZone: BUSINESS_TIME_ZONE, dateStyle: 'short', timeStyle: 'short' }).format(date))
    expect(formatBusinessTimestamp(iso, { locale: 'en-US', preset: 'mediumDate' }))
      .toBe(new Intl.DateTimeFormat('en-US', { timeZone: BUSINESS_TIME_ZONE, dateStyle: 'medium' }).format(date))
    expect(formatBusinessTimestamp(iso, { locale: 'zh-CN', preset: 'mediumDate' }))
      .toBe(new Intl.DateTimeFormat('zh-CN', { timeZone: BUSINESS_TIME_ZONE, dateStyle: 'medium' }).format(date))
    expect(formatBusinessTimestamp('not-a-date', { locale: 'zh-CN', preset: 'mediumDate' })).toBe('—')
    expect(formatBusinessTimestamp(iso, { locale: 'en-US', preset: 'mediumDateTime' }))
      .toBe(new Intl.DateTimeFormat('en-US', { timeZone: BUSINESS_TIME_ZONE, dateStyle: 'medium', timeStyle: 'short' }).format(date))
    expect(formatBusinessTimestamp(iso, { locale: 'en-US', preset: 'shortMonthDate' }))
      .toBe(new Intl.DateTimeFormat('en-US', { timeZone: BUSINESS_TIME_ZONE, year: 'numeric', month: 'short', day: 'numeric' }).format(date))
    expect(formatBusinessTimestamp(iso, { locale: 'zh-CN', preset: 'shortMonthDateTime' }))
      .toBe(new Intl.DateTimeFormat('zh-CN', { timeZone: BUSINESS_TIME_ZONE, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date))
    expect(formatBusinessTimestamp(iso, { locale: 'en-US', preset: 'compactMonthDayTime' }))
      .toBe(new Intl.DateTimeFormat('en-US', { timeZone: BUSINESS_TIME_ZONE, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(date))
  })

  it('supports custom formatOptions while always keeping BUSINESS_TIME_ZONE pinned', () => {
    const iso = '2026-05-01T16:30:00Z'
    const formatted = formatBusinessTimestamp(iso, {
      locale: 'en-US',
      formatOptions: {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        // Runtime safeguard: even if a caller casts an extra timeZone property, BUSINESS_TIME_ZONE wins.
        ...({ timeZone: 'UTC' } as Record<string, unknown>)
      }
    })
    expect(formatted).toBe('May 2, 2026')
  })

  it('distinguishes empty fallback from invalid fallback modes', () => {
    expect(formatBusinessTimestamp(null)).toBe('—')
    expect(formatBusinessTimestamp(undefined, { emptyFallback: '' })).toBe('')
    expect(formatBusinessTimestamp('', { emptyFallback: '刚刚', invalidFallback: 'raw' })).toBe('刚刚')

    expect(formatBusinessTimestamp('not-a-date', { emptyFallback: '刚刚', invalidFallback: 'fallback' })).toBe('刚刚')
    expect(formatBusinessTimestamp('not-a-date', { emptyFallback: '—', invalidFallback: 'raw' })).toBe('not-a-date')
    expect(formatBusinessTimestamp('not-a-date', { emptyFallback: 'N/A', invalidFallback: 'raw' })).toBe('not-a-date')
  })

  it('preserves admin shortDateTime and order isoDateTime call-site contracts', () => {
    const utcCrossMidnight = '2026-05-01T16:05:00Z'
    const expectedShort = new Intl.DateTimeFormat('zh-CN', {
      timeZone: BUSINESS_TIME_ZONE,
      dateStyle: 'short',
      timeStyle: 'short'
    }).format(new Date(utcCrossMidnight))

    expect(formatBusinessTimestamp(utcCrossMidnight, { locale: 'zh-CN', preset: 'shortDateTime', emptyFallback: '', invalidFallback: 'raw' })).toBe(expectedShort)
    expect(formatBusinessTimestamp(null, { locale: 'zh-CN', preset: 'shortDateTime', emptyFallback: '', invalidFallback: 'raw' })).toBe('')
    expect(formatBusinessTimestamp('bad-ts', { locale: 'zh-CN', preset: 'shortDateTime', emptyFallback: '', invalidFallback: 'raw' })).toBe('bad-ts')

    expect(formatBusinessTimestamp(utcCrossMidnight, { preset: 'isoDateTime', invalidFallback: 'raw' })).toBe('2026-05-02 00:05')
    expect(formatBusinessTimestamp(null, { preset: 'isoDateTime', invalidFallback: 'raw' })).toBe('—')
    expect(formatBusinessTimestamp('bad-ts', { preset: 'isoDateTime', invalidFallback: 'raw' })).toBe('bad-ts')
  })
})
