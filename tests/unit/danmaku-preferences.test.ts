import { describe, expect, it } from 'vitest'
import {
  compileDanmakuRegexes,
  createDefaultDanmakuPreferences,
  DANMAKU_MAX_REGEX_LENGTH,
  displayAreaToMargin,
  formatDanmakuTime,
  getAllowedDanmakuModes,
  normalizeDanmakuPreferences,
  shouldAllowDanmaku,
  validateDanmakuRegex
} from '../../app/features/content/model/danmakuPreferences'

describe('danmakuPreferences model', () => {
  describe('validateDanmakuRegex', () => {
    it('accepts safe valid patterns', () => {
      const result = validateDanmakuRegex('  ^spoiler|剧透\\d+$  ')
      expect(result.ok).toBe(true)
      if (result.ok) {
        expect(result.pattern).toBe('^spoiler|剧透\\d+$')
        expect(result.regex.test('SPOILER')).toBe(true)
      }
    })

    it('rejects empty patterns', () => {
      expect(validateDanmakuRegex('   ')).toEqual({ ok: false, error: 'empty' })
    })

    it('rejects patterns exceeding max length', () => {
      const overLimit = 'a'.repeat(DANMAKU_MAX_REGEX_LENGTH + 1)
      expect(validateDanmakuRegex(overLimit)).toEqual({ ok: false, error: 'too_long' })
    })

    it('rejects invalid regex syntax without throwing', () => {
      expect(validateDanmakuRegex('[unclosed(')).toEqual({ ok: false, error: 'invalid' })
    })

    it('rejects catastrophic backtracking / ReDoS patterns', () => {
      expect(validateDanmakuRegex('(a+)+')).toEqual({ ok: false, error: 'unsafe' })
      expect(validateDanmakuRegex('([a-z]*)*$')).toEqual({ ok: false, error: 'unsafe' })
      expect(validateDanmakuRegex('(foo+){2,}')).toEqual({ ok: false, error: 'unsafe' })
      expect(validateDanmakuRegex('([a-z])\\1+')).toEqual({ ok: false, error: 'unsafe' })
      expect(validateDanmakuRegex('a{100}')).toEqual({ ok: false, error: 'unsafe' })
    })
  })

  describe('shouldAllowDanmaku', () => {
    it('filters by mode toggles (scroll, top, bottom)', () => {
      const prefs = createDefaultDanmakuPreferences()
      prefs.shield.allowTop = false
      prefs.shield.allowBottom = false

      expect(shouldAllowDanmaku({ text: 'scroll', mode: 0 }, prefs)).toBe(true)
      expect(shouldAllowDanmaku({ text: 'top', mode: 1 }, prefs)).toBe(false)
      expect(shouldAllowDanmaku({ text: 'bottom', mode: 2 }, prefs)).toBe(false)

      prefs.shield.allowScroll = false
      expect(shouldAllowDanmaku({ text: 'scroll', mode: 0 }, prefs)).toBe(false)
    })

    it('filters case-insensitively by blocked keywords', () => {
      const prefs = createDefaultDanmakuPreferences()
      prefs.shield.keywords = ['Spoiler', '剧透']

      expect(shouldAllowDanmaku({ text: 'big SPOILER ahead', mode: 0 }, prefs)).toBe(false)
      expect(shouldAllowDanmaku({ text: '前方剧透预警', mode: 0 }, prefs)).toBe(false)
      expect(shouldAllowDanmaku({ text: 'great animation!', mode: 0 }, prefs)).toBe(true)
    })

    it('filters by compiled regex rules', () => {
      const prefs = createDefaultDanmakuPreferences()
      prefs.shield.regexes = ['^\\d{4,}$', 'spam\\s*link']
      const compiled = compileDanmakuRegexes(prefs.shield.regexes)

      expect(shouldAllowDanmaku({ text: '233333', mode: 0 }, prefs, compiled)).toBe(false)
      expect(shouldAllowDanmaku({ text: 'check SPAM   LINK', mode: 0 }, prefs, compiled)).toBe(false)
      expect(shouldAllowDanmaku({ text: '233', mode: 0 }, prefs, compiled)).toBe(true)
    })
  })

  describe('normalizeDanmakuPreferences & helpers', () => {
    it('clamps out-of-range display values and drops invalid/unsafe regexes', () => {
      const normalized = normalizeDanmakuPreferences({
        shield: {
          allowScroll: false,
          allowTop: true,
          allowBottom: 'bad',
          keywords: ['  foo ', 'FOO', '', 'bar'],
          regexes: ['valid\\d+', '(a+)+', '[broken', 'valid\\d+']
        },
        display: {
          opacity: 5,
          speed: -2,
          fontSize: 99,
          displayArea: 60
        }
      })

      expect(normalized.shield).toEqual({
        allowScroll: false,
        allowTop: true,
        allowBottom: true,
        keywords: ['foo', 'bar'],
        regexes: ['valid\\d+']
      })
      expect(normalized.display).toEqual({
        opacity: 1,
        speed: 1,
        fontSize: 36,
        displayArea: 100
      })
      expect(getAllowedDanmakuModes(normalized.shield)).toEqual([1, 2])
    })

    it('maps display area percentages to artplayer-plugin-danmuku margins', () => {
      expect(displayAreaToMargin(25)).toEqual([10, '75%'])
      expect(displayAreaToMargin(50)).toEqual([10, '50%'])
      expect(displayAreaToMargin(75)).toEqual([10, '25%'])
      expect(displayAreaToMargin(100)).toEqual([10, '10%'])
    })

    it('formats timestamps cleanly for minutes and hours', () => {
      expect(formatDanmakuTime(0)).toBe('00:00')
      expect(formatDanmakuTime(65.9)).toBe('01:05')
      expect(formatDanmakuTime(3661)).toBe('1:01:01')
      expect(formatDanmakuTime(-10)).toBe('00:00')
    })
  })
})
