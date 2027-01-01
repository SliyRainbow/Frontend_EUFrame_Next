import { vi } from 'vitest'
import { escapeAttrValue, isRtlContainer, sanitizeAriaIdSegment } from '../../app/composables/ui/ariaHelpers'

describe('ariaHelpers', () => {
  describe('sanitizeAriaIdSegment', () => {
    it('normalizes whitespace and punctuation into selector-safe ID segments', () => {
      expect(sanitizeAriaIdSegment('  foo/bar:baz  ')).toBe('foo-bar-baz')
      expect(sanitizeAriaIdSegment('tab_1-alpha')).toBe('tab_1-alpha')
      expect(sanitizeAriaIdSegment(42)).toBe('42')
    })

    it('falls back to "item" when no valid characters remain', () => {
      expect(sanitizeAriaIdSegment('')).toBe('item')
      expect(sanitizeAriaIdSegment('   ')).toBe('item')
      expect(sanitizeAriaIdSegment('***')).toBe('item')
    })
  })

  describe('escapeAttrValue', () => {
    it('escapes backslashes and double quotes', () => {
      expect(escapeAttrValue('plain-id')).toBe('plain-id')
      expect(escapeAttrValue('a"b\\c')).toBe('a\\"b\\\\c')
    })
  })

  describe('isRtlContainer', () => {
    it('returns false for null host', () => {
      expect(isRtlContainer(null)).toBe(false)
    })

    it('detects RTL via explicit dir attribute', () => {
      const el = document.createElement('div')
      el.dir = 'RTL'
      expect(isRtlContainer(el)).toBe(true)
    })

    it('detects RTL via computed style and falls back safely on error', () => {
      const el = document.createElement('div')
      const spy = vi.spyOn(window, 'getComputedStyle').mockReturnValue({
        direction: 'rtl'
      } as CSSStyleDeclaration)

      expect(isRtlContainer(el)).toBe(true)

      spy.mockImplementation(() => {
        throw new Error('computed style unavailable')
      })
      expect(isRtlContainer(el)).toBe(false)

      spy.mockRestore()
    })
  })
})
