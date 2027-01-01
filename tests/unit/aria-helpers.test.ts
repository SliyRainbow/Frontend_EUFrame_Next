import { vi } from 'vitest'
import {
  escapeAttrValue,
  findEdgeEnabledIndex,
  findWrappedEnabledIndex,
  focusAriaElementById,
  isRtlContainer,
  normalizeAriaAttribute,
  sanitizeAriaIdSegment
} from '../../app/composables/ui/ariaHelpers'

describe('ariaHelpers', () => {
  describe('normalizeAriaAttribute', () => {
    it('normalizes booleans to string tokens, preserves string tokens, and passes through undefined', () => {
      expect(normalizeAriaAttribute(true)).toBe('true')
      expect(normalizeAriaAttribute(false)).toBe('false')
      expect(normalizeAriaAttribute('true')).toBe('true')
      expect(normalizeAriaAttribute('false')).toBe('false')
      expect(normalizeAriaAttribute('mixed')).toBe('mixed')
      expect(normalizeAriaAttribute('menu')).toBe('menu')
      expect(normalizeAriaAttribute('page')).toBe('page')
      expect(normalizeAriaAttribute(undefined)).toBeUndefined()
    })
  })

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

  describe('focusAriaElementById', () => {
    it('prefers focusing a matching element inside the host container over an external document element', () => {
      const targetId = 'scoped-aria-target'
      const outer = document.createElement('button')
      outer.id = targetId
      const host = document.createElement('div')
      const inner = document.createElement('button')
      inner.id = targetId
      host.appendChild(inner)
      document.body.appendChild(outer)
      document.body.appendChild(host)

      try {
        focusAriaElementById(host, targetId)
        expect(document.activeElement).toBe(inner)
      } finally {
        outer.remove()
        host.remove()
      }
    })

    it('falls back to document.getElementById when host is null or does not contain the target', () => {
      const target = document.createElement('button')
      target.id = 'fallback-aria-target'
      const emptyHost = document.createElement('div')
      document.body.appendChild(target)
      document.body.appendChild(emptyHost)

      try {
        focusAriaElementById(null, 'fallback-aria-target')
        expect(document.activeElement).toBe(target)

        target.blur()
        focusAriaElementById(emptyHost, 'fallback-aria-target')
        expect(document.activeElement).toBe(target)
      } finally {
        target.remove()
        emptyHost.remove()
      }
    })

    it('is a no-op when no matching element exists', () => {
      const host = document.createElement('div')
      expect(() => focusAriaElementById(host, 'missing-aria-id')).not.toThrow()
      expect(() => focusAriaElementById(null, 'missing-aria-id')).not.toThrow()
    })
  })

  describe('findEdgeEnabledIndex', () => {
    it('returns -1 for empty lists', () => {
      expect(findEdgeEnabledIndex([], true)).toBe(-1)
      expect(findEdgeEnabledIndex([], false)).toBe(-1)
    })

    it('returns first or last index when isDisabled is omitted', () => {
      expect(findEdgeEnabledIndex(['a', 'b', 'c'], true)).toBe(0)
      expect(findEdgeEnabledIndex(['a', 'b', 'c'], false)).toBe(2)
    })

    it('skips disabled items from start and end, returning -1 when all are disabled', () => {
      const items = ['a', 'b', 'c', 'd'] as const
      const disabled = (key: string) => key === 'a' || key === 'd'
      expect(findEdgeEnabledIndex(items, true, disabled)).toBe(1)
      expect(findEdgeEnabledIndex(items, false, disabled)).toBe(2)
      expect(findEdgeEnabledIndex(items, true, () => true)).toBe(-1)
      expect(findEdgeEnabledIndex(items, false, () => true)).toBe(-1)
    })
  })

  describe('findWrappedEnabledIndex', () => {
    it('returns -1 for empty lists', () => {
      expect(findWrappedEnabledIndex([], 0, 1)).toBe(-1)
      expect(findWrappedEnabledIndex([], 0, -1)).toBe(-1)
    })

    it('wraps forward, backward, and multi-step jumps without isDisabled', () => {
      const items = ['a', 'b', 'c', 'd'] as const
      expect(findWrappedEnabledIndex(items, 3, 1)).toBe(0)
      expect(findWrappedEnabledIndex(items, 0, -1)).toBe(3)
      expect(findWrappedEnabledIndex(items, 2, 2)).toBe(0)
      expect(findWrappedEnabledIndex(items, 1, -2)).toBe(3)
    })

    it('skips disabled items in step direction and returns -1 when all are disabled', () => {
      const items = ['a', 'b', 'c', 'd'] as const
      const disabled = (key: string) => key === 'b' || key === 'c'
      expect(findWrappedEnabledIndex(items, 0, 1, disabled)).toBe(3)
      expect(findWrappedEnabledIndex(items, 3, -1, disabled)).toBe(0)
      expect(findWrappedEnabledIndex(items, 3, 1, disabled)).toBe(0)
      expect(findWrappedEnabledIndex(items, 0, 1, key => key !== 'a')).toBe(0)
      expect(findWrappedEnabledIndex(items, 0, 1, () => true)).toBe(-1)
    })
  })
})
