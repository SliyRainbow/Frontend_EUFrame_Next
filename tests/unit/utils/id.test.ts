import { describe, expect, it } from 'vitest'
import { routeParamId, routeQueryId, routeQueryOption, routeQueryText, routeQueryValue } from '../../../app/utils/id'

describe('route query and param helpers', () => {
  describe('routeQueryValue', () => {
    it('returns non-empty string values as-is', () => {
      expect(routeQueryValue('works')).toBe('works')
      expect(routeQueryValue('  spaced  ')).toBe('  spaced  ')
    })

    it('unwraps the first element when given an array', () => {
      expect(routeQueryValue(['latest', 'popular'])).toBe('latest')
      expect(routeQueryValue(['', 'popular'])).toBeUndefined()
      expect(routeQueryValue([null, 'popular'])).toBeUndefined()
      expect(routeQueryValue([])).toBeUndefined()
    })

    it('returns undefined for empty strings, null, undefined, and non-strings', () => {
      expect(routeQueryValue('')).toBeUndefined()
      expect(routeQueryValue(null)).toBeUndefined()
      expect(routeQueryValue(undefined)).toBeUndefined()
      expect(routeQueryValue(42)).toBeUndefined()
      expect(routeQueryValue({})).toBeUndefined()
    })
  })

  describe('routeQueryText', () => {
    it('returns trimmed strings', () => {
      expect(routeQueryText('hello')).toBe('hello')
      expect(routeQueryText('  hello world  ')).toBe('hello world')
      expect(routeQueryText('')).toBe('')
      expect(routeQueryText('   ')).toBe('')
    })

    it('unwraps the first element when given an array', () => {
      expect(routeQueryText(['  first  ', 'second'])).toBe('first')
      expect(routeQueryText(['   ', 'second'])).toBe('')
      expect(routeQueryText([null, 'second'])).toBe('')
      expect(routeQueryText([])).toBe('')
    })

    it('returns the default or custom fallback for null, undefined, and non-strings', () => {
      expect(routeQueryText(null)).toBe('')
      expect(routeQueryText(undefined)).toBe('')
      expect(routeQueryText(123)).toBe('')
      expect(routeQueryText(null, 'code')).toBe('code')
      expect(routeQueryText(undefined, 'S256')).toBe('S256')
      expect(routeQueryText([null], 'fallback')).toBe('fallback')
      expect(routeQueryText([], 'fallback')).toBe('fallback')
      expect(routeQueryText(123, 'fallback')).toBe('fallback')
    })

    it('returns empty string rather than fallback when given an empty or whitespace-only string', () => {
      expect(routeQueryText('', 'fallback')).toBe('')
      expect(routeQueryText('   ', 'fallback')).toBe('')
    })
  })

  describe('routeQueryId', () => {
    it('returns trimmed positive decimal ID strings', () => {
      expect(routeQueryId('42')).toBe('42')
      expect(routeQueryId('  12345  ')).toBe('12345')
      expect(routeQueryId('9007199254740993')).toBe('9007199254740993')
    })

    it('unwraps the first element when given an array', () => {
      expect(routeQueryId([' 99 ', '100'])).toBe('99')
      expect(routeQueryId(['abc', '100'])).toBe('')
      expect(routeQueryId([null, '100'])).toBe('')
      expect(routeQueryId([])).toBe('')
    })

    it('returns empty string for invalid ID strings and non-strings', () => {
      expect(routeQueryId('')).toBe('')
      expect(routeQueryId('   ')).toBe('')
      expect(routeQueryId('0')).toBe('')
      expect(routeQueryId('01')).toBe('')
      expect(routeQueryId('-1')).toBe('')
      expect(routeQueryId('12.3')).toBe('')
      expect(routeQueryId('12abc')).toBe('')
      expect(routeQueryId(null)).toBe('')
      expect(routeQueryId(undefined)).toBe('')
      expect(routeQueryId(42)).toBe('')
      expect(routeQueryId({})).toBe('')
    })
  })

  describe('routeQueryOption', () => {
    const lowerOptions = ['unknown', 'failed', 'due'] as const
    const upperOptions = ['ALL', 'PAID', 'REFUNDED'] as const

    it('returns matching allowlisted values and trims whitespace', () => {
      expect(routeQueryOption('failed', lowerOptions, 'unknown')).toBe('failed')
      expect(routeQueryOption('  due  ', lowerOptions, 'unknown')).toBe('due')
    })

    it('preserves case sensitivity by default and normalizes when uppercase is enabled', () => {
      expect(routeQueryOption('FAILED', lowerOptions, 'unknown')).toBe('unknown')
      expect(routeQueryOption('paid', upperOptions, 'ALL')).toBe('ALL')
      expect(routeQueryOption('paid', upperOptions, 'ALL', { uppercase: false })).toBe('ALL')
      expect(routeQueryOption('paid', upperOptions, 'ALL', { uppercase: true })).toBe('PAID')
      expect(routeQueryOption('  refunded  ', upperOptions, 'ALL', { uppercase: true })).toBe('REFUNDED')
    })

    it('unwraps the first element when given an array', () => {
      expect(routeQueryOption(['due', 'failed'], lowerOptions, 'unknown')).toBe('due')
      expect(routeQueryOption(['  paid  ', 'refunded'], upperOptions, 'ALL', { uppercase: true })).toBe('PAID')
      expect(routeQueryOption(['invalid', 'failed'], lowerOptions, 'unknown')).toBe('unknown')
      expect(routeQueryOption([null, 'failed'], lowerOptions, 'unknown')).toBe('unknown')
      expect(routeQueryOption([], lowerOptions, 'unknown')).toBe('unknown')
    })

    it('returns fallback for empty, unknown, null, undefined, and non-string inputs', () => {
      expect(routeQueryOption('', lowerOptions, 'unknown')).toBe('unknown')
      expect(routeQueryOption('   ', lowerOptions, 'unknown')).toBe('unknown')
      expect(routeQueryOption('other', lowerOptions, 'unknown')).toBe('unknown')
      expect(routeQueryOption(null, lowerOptions, 'unknown')).toBe('unknown')
      expect(routeQueryOption(undefined, lowerOptions, 'unknown')).toBe('unknown')
      expect(routeQueryOption(42, lowerOptions, 'unknown')).toBe('unknown')
      expect(routeQueryOption({}, lowerOptions, 'unknown')).toBe('unknown')
    })
  })

  describe('routeParamId', () => {
    it('unwraps and trims string route params', () => {
      expect(routeParamId(' 42 ')).toBe('42')
      expect(routeParamId([' 99 ', '100'])).toBe('99')
      expect(routeParamId(undefined)).toBe('')
    })
  })
})
