import { describe, expect, it } from 'vitest'
import { DANMAKU_MAX_LENGTH, escapeDanmakuForRender, sanitizeDanmaku } from '../../app/utils/sanitizeDanmaku'

describe('sanitizeDanmaku', () => {
  it('returns null for non-string / empty / whitespace-only input', () => {
    expect(sanitizeDanmaku(null)).toBeNull()
    expect(sanitizeDanmaku(undefined)).toBeNull()
    expect(sanitizeDanmaku(123)).toBeNull()
    expect(sanitizeDanmaku('')).toBeNull()
    expect(sanitizeDanmaku('   ')).toBeNull()
    expect(sanitizeDanmaku('\n\t  \r')).toBeNull()
  })

  it('trims and collapses internal whitespace', () => {
    expect(sanitizeDanmaku('  hello\n\nworld  ')).toBe('hello world')
    expect(sanitizeDanmaku('a\tb\tc')).toBe('a b c')
  })

  it('strips zero-width and bidi-override characters', () => {
    // 包含零宽空格 U+200B、双向覆盖 U+202E、隔离符 U+2066 等
    const dirty = 'safe​‮text⁦here'
    expect(sanitizeDanmaku(dirty)).toBe('safetexthere')
  })

  it('strips ASCII control characters', () => {
    // \x00-\x1F 区控制字符
    expect(sanitizeDanmaku('hi\x00\x07\x1Fbye')).toBe('hibye')
  })

  it('truncates to DANMAKU_MAX_LENGTH', () => {
    const long = 'a'.repeat(DANMAKU_MAX_LENGTH + 50)
    const result = sanitizeDanmaku(long)
    expect(result).not.toBeNull()
    expect(result!.length).toBe(DANMAKU_MAX_LENGTH)
  })

  it('passes through normal text untouched', () => {
    expect(sanitizeDanmaku('哈哈哈 awesome 弹幕 🚀')).toBe('哈哈哈 awesome 弹幕 🚀')
  })

  it('matches the backend HTML escaping used for persisted and echoed danmaku', () => {
    expect(escapeDanmakuForRender(`<a x="1">Tom & Jerry's</a>`))
      .toBe('&lt;a x=&quot;1&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;')
  })
})
