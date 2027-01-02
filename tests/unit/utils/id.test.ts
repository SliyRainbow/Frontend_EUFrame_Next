import { describe, expect, it } from 'vitest'
import { routeParamId, routeQueryText, routeQueryValue } from '../../../app/utils/id'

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

  describe('routeParamId', () => {
    it('unwraps and trims string route params', () => {
      expect(routeParamId(' 42 ')).toBe('42')
      expect(routeParamId([' 99 ', '100'])).toBe('99')
      expect(routeParamId(undefined)).toBe('')
    })
  })
})
