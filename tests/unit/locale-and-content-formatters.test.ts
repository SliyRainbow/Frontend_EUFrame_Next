import { describe, expect, it } from 'vitest'
import { isEnglishLocale } from '../../app/utils/locale'
import { formatCompactCount, formatDurationMilliseconds } from '../../app/features/content/presentation/formatters'
import { formatContentCount, formatMediaDuration } from '../../app/features/content/presentation/detailPresentation'
import { formatCount, formatDurationMs } from '../../app/features/content/presentation/feedMappers'

describe('isEnglishLocale', () => {
  it('matches English locale prefixes case-insensitively', () => {
    expect(isEnglishLocale('en')).toBe(true)
    expect(isEnglishLocale('en-US')).toBe(true)
    expect(isEnglishLocale('EN-GB')).toBe(true)
    expect(isEnglishLocale('En')).toBe(true)
  })

  it('returns false for non-English or empty locales', () => {
    expect(isEnglishLocale('zh-CN')).toBe(false)
    expect(isEnglishLocale('ja-JP')).toBe(false)
    expect(isEnglishLocale('')).toBe(false)
    expect(isEnglishLocale(undefined)).toBe(false)
  })
})

describe('formatCompactCount', () => {
  it('formats counts in zh-CN by default', () => {
    expect(formatCompactCount(0)).toBe('0')
    expect(formatCompactCount(9999)).toBe('9999')
    expect(formatCompactCount(10_000)).toBe('1.0万')
    expect(formatCompactCount(12_345, 'zh-CN')).toBe('1.2万')
    expect(formatCompactCount(-5, 'zh-CN')).toBe('-5')
  })

  it('formats counts with K/M suffixes in en-US', () => {
    expect(formatCompactCount(0, 'en-US')).toBe('0')
    expect(formatCompactCount(999, 'en-US')).toBe('999')
    expect(formatCompactCount(1_000, 'en-US')).toBe('1K')
    expect(formatCompactCount(12_500, 'en-US')).toBe('12.5K')
    expect(formatCompactCount(18_000, 'en-US')).toBe('18K')
    expect(formatCompactCount(1_000_000, 'en-US')).toBe('1M')
    expect(formatCompactCount(2_500_000, 'en-US')).toBe('2.5M')
    expect(formatCompactCount(-5, 'en-US')).toBe('-5')
  })
})

describe('formatDurationMilliseconds', () => {
  it('returns the configured empty fallback for null, undefined, negative, and non-finite inputs', () => {
    for (const invalid of [null, undefined, -1, -5000, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(formatDurationMilliseconds(invalid)).toBe('')
      expect(formatDurationMilliseconds(invalid, '00:00')).toBe('00:00')
    }
  })

  it('formats zero, sub-hour MM:SS, and hour-rollover HH:MM:SS durations', () => {
    expect(formatDurationMilliseconds(0)).toBe('00:00')
    expect(formatDurationMilliseconds(999)).toBe('00:00')
    expect(formatDurationMilliseconds(65_000)).toBe('01:05')
    expect(formatDurationMilliseconds(185_000)).toBe('03:05')
    expect(formatDurationMilliseconds(3_599_999)).toBe('59:59')
    expect(formatDurationMilliseconds(3_600_000)).toBe('01:00:00')
    expect(formatDurationMilliseconds(3_661_000)).toBe('01:01:01')
  })
})

describe('preserved presentation formatter wrappers', () => {
  it('preserves formatContentCount negative clamping and locale formatting', () => {
    expect(formatContentCount(-12)).toBe('0')
    expect(formatContentCount(-12, 'en-US')).toBe('0')
    expect(formatContentCount(0)).toBe('0')
    expect(formatContentCount(12_345, 'zh-CN')).toBe('1.2万')
    expect(formatContentCount(18_000, 'en-US')).toBe('18K')
  })

  it('preserves formatCount null coalescing without clamping negatives', () => {
    expect(formatCount(null)).toBe('0')
    expect(formatCount(null, 'en-US')).toBe('0')
    expect(formatCount(-7)).toBe('-7')
    expect(formatCount(-7, 'en-US')).toBe('-7')
    expect(formatCount(12_345, 'zh-CN')).toBe('1.2万')
    expect(formatCount(12_500, 'en-US')).toBe('12.5K')
  })

  it('preserves formatMediaDuration 00:00 fallback semantics', () => {
    expect(formatMediaDuration(null)).toBe('00:00')
    expect(formatMediaDuration(-1000)).toBe('00:00')
    expect(formatMediaDuration(Number.NaN)).toBe('00:00')
    expect(formatMediaDuration(Number.POSITIVE_INFINITY)).toBe('00:00')
    expect(formatMediaDuration(0)).toBe('00:00')
    expect(formatMediaDuration(185_000)).toBe('03:05')
    expect(formatMediaDuration(3_661_000)).toBe('01:01:01')
  })

  it('preserves formatDurationMs empty-string fallback semantics', () => {
    expect(formatDurationMs(null)).toBe('')
    expect(formatDurationMs(undefined)).toBe('')
    expect(formatDurationMs(-1000)).toBe('')
    expect(formatDurationMs(Number.NaN)).toBe('')
    expect(formatDurationMs(Number.POSITIVE_INFINITY)).toBe('')
    expect(formatDurationMs(0)).toBe('00:00')
    expect(formatDurationMs(185_000)).toBe('03:05')
    expect(formatDurationMs(3_661_000)).toBe('01:01:01')
  })
})
