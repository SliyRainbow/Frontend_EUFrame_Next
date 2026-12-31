import {
  clampScrollRatio,
  computeScrollRatio,
  computeScrollTopFromRatio,
  DEFAULT_READER_PREFERENCES,
  isDefaultReaderPreferences,
  mergeReadingProgress,
  normalizeReaderPreferences,
  normalizeReadingProgressMap,
  READER_THEMES,
  recordWorkChapterProgress,
  resolveReaderTypographyVars,
  resolveResumedChapter
} from '../../app/features/content/model/literatureReaderPreferences'

describe('literature reader preferences model', () => {
  it('normalizes partial, legacy, or malformed preferences back to safe defaults', () => {
    expect(READER_THEMES).toEqual(['default', 'sepia', 'warm', 'dark'])
    expect(DEFAULT_READER_PREFERENCES.theme).toBe('default')
    expect(normalizeReaderPreferences(null)).toEqual(DEFAULT_READER_PREFERENCES)

    // Legacy localStorage record missing `theme` falls back cleanly to 'default'
    expect(normalizeReaderPreferences({
      fontFamily: 'serif',
      fontSize: 'huge',
      lineSpacing: 'relaxed',
      pageWidth: 'wide'
    })).toEqual({
      fontFamily: 'serif',
      fontSize: 'md',
      lineSpacing: 'relaxed',
      pageWidth: 'wide',
      theme: 'default'
    })

    // Valid themes are preserved; invalid themes fall back to 'default'
    expect(normalizeReaderPreferences({ theme: 'sepia' }).theme).toBe('sepia')
    expect(normalizeReaderPreferences({ theme: 'warm' }).theme).toBe('warm')
    expect(normalizeReaderPreferences({ theme: 'dark' }).theme).toBe('dark')
    expect(normalizeReaderPreferences({ theme: 'neon' }).theme).toBe('default')

    expect(isDefaultReaderPreferences({ ...DEFAULT_READER_PREFERENCES })).toBe(true)
    expect(isDefaultReaderPreferences({ ...DEFAULT_READER_PREFERENCES, pageWidth: 'wide' })).toBe(false)
    expect(isDefaultReaderPreferences({ ...DEFAULT_READER_PREFERENCES, theme: 'sepia' })).toBe(false)
  })

  it('maps typography, column width, and scoped theme settings to CSS variables', () => {
    const defaultVars = resolveReaderTypographyVars({
      fontFamily: 'serif',
      fontSize: 'lg',
      lineSpacing: 'relaxed',
      pageWidth: 'wide',
      theme: 'default'
    })
    expect(defaultVars['--reader-font-family']).toContain('Noto Serif SC')
    expect(defaultVars['--reader-font-size']).toBe('1.25rem')
    expect(defaultVars['--reader-line-height']).toBe('2.16')
    expect(defaultVars['--reader-max-width']).toBe('76rem')
    expect(defaultVars['--reader-surface']).toBeUndefined()
    expect(defaultVars['--reader-on-surface']).toBeUndefined()
    expect(defaultVars['--reader-on-surface-muted']).toBeUndefined()
    expect(defaultVars['--reader-surface-container']).toBeUndefined()

    for (const theme of ['sepia', 'warm', 'dark'] as const) {
      const themedVars = resolveReaderTypographyVars({
        ...DEFAULT_READER_PREFERENCES,
        theme
      })
      expect(themedVars['--reader-surface']).toBeTruthy()
      expect(themedVars['--reader-on-surface']).toBeTruthy()
      expect(themedVars['--reader-on-surface-muted']).toBeTruthy()
      expect(themedVars['--reader-surface-container']).toBeTruthy()
      expect(themedVars['--reader-surface-container-hover']).toBeTruthy()
    }
  })

  it('meets WCAG 2.2 AA (>= 4.5:1) contrast for primary and muted text across sepia, warm, and dark surfaces including hover', () => {
    const parseHex = (hex: string): readonly [number, number, number] => {
      const clean = hex.trim().replace(/^#/, '')
      return [
        Number.parseInt(clean.slice(0, 2), 16),
        Number.parseInt(clean.slice(2, 4), 16),
        Number.parseInt(clean.slice(4, 6), 16)
      ]
    }
    const luminance = ([r, g, b]: readonly [number, number, number]) => {
      const [rl, gl, bl] = [r, g, b].map((channel) => {
        const srgb = channel / 255
        return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
      })
      return rl! * 0.2126 + gl! * 0.7152 + bl! * 0.0722
    }
    const contrastRatio = (fg: string, bg: string) => {
      const l1 = luminance(parseHex(fg))
      const l2 = luminance(parseHex(bg))
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
    }

    const surfaces = ['--reader-surface', '--reader-surface-container', '--reader-surface-container-hover'] as const
    for (const theme of ['sepia', 'warm', 'dark'] as const) {
      const vars = resolveReaderTypographyVars({ ...DEFAULT_READER_PREFERENCES, theme })
      for (const surface of surfaces) {
        expect(contrastRatio(vars['--reader-on-surface']!, vars[surface]!), `${theme} on-surface vs ${surface}`).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(vars['--reader-on-surface-muted']!, vars[surface]!), `${theme} on-surface-muted vs ${surface}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('records bounded per-work chapter progress sorted by recency', () => {
    let map = normalizeReadingProgressMap({
      bad: { chapterId: '1', updatedAt: 10 },
      9: { chapterId: 'invalid', updatedAt: 10 },
      12: { chapterId: '34', updatedAt: 100 }
    })
    expect(Object.keys(map)).toEqual(['12'])

    for (let i = 1; i <= 85; i++) {
      map = recordWorkChapterProgress(map, String(i), String(i * 10), i)
    }
    expect(Object.keys(map)).toHaveLength(80)
    expect(map['85']?.chapterId).toBe('850')
    expect(map['85']?.scrollRatio).toBe(0)
    expect(map['1']).toBeUndefined()
  })

  it('clamps scrollRatio to [0, 1] and defaults legacy or invalid values to 0', () => {
    expect(clampScrollRatio(-0.5)).toBe(0)
    expect(clampScrollRatio(-0)).toBe(0)
    expect(Object.is(clampScrollRatio(-0), 0)).toBe(true)
    expect(clampScrollRatio(0.42)).toBe(0.42)
    expect(clampScrollRatio(1.8)).toBe(1)
    expect(clampScrollRatio(Number.NaN)).toBe(0)
    expect(clampScrollRatio(Number.POSITIVE_INFINITY)).toBe(0)
    expect(clampScrollRatio('0.5')).toBe(0)

    const map = normalizeReadingProgressMap({
      9: { chapterId: '11', scrollRatio: 1.5, updatedAt: 500 },
      10: { chapterId: '22', updatedAt: 400 }
    })
    expect(map['9']).toEqual({ chapterId: '11', scrollRatio: 1, updatedAt: 500 })
    expect(map['10']).toEqual({ chapterId: '22', scrollRatio: 0, updatedAt: 400 })
  })

  it('merges local and remote progress using updatedAt last-write-wins', () => {
    expect(mergeReadingProgress(null, null)).toEqual({ entry: null, shouldPushLocal: false })

    const local = { chapterId: '12', scrollRatio: 0.4, updatedAt: 2000 }
    const remote = { chapterId: '11', scrollRatio: 0.9, updatedAt: 1000 }
    expect(mergeReadingProgress(local, null)).toEqual({ entry: local, shouldPushLocal: true })
    expect(mergeReadingProgress(null, remote)).toEqual({ entry: remote, shouldPushLocal: false })
    expect(mergeReadingProgress(local, remote)).toEqual({ entry: local, shouldPushLocal: true })

    // Remote wins when newer or tied
    const newerRemote = { chapterId: '13', scrollRatio: 0.25, updatedAt: 3000 }
    expect(mergeReadingProgress(local, newerRemote)).toEqual({ entry: newerRemote, shouldPushLocal: false })
    const tiedRemote = { chapterId: '13', scrollRatio: 0.25, updatedAt: 2000 }
    expect(mergeReadingProgress(local, tiedRemote)).toEqual({ entry: tiedRemote, shouldPushLocal: false })

    // Identical chapterId & scrollRatio skips redundant push even if local timestamp is slightly newer
    const sameRemote = { chapterId: '12', scrollRatio: 0.4, updatedAt: 1500 }
    expect(mergeReadingProgress(local, sameRemote)).toEqual({ entry: local, shouldPushLocal: false })
  })

  it('resolves resume target including chapter 1 mid-chapter progress and falls back on deleted chapters', () => {
    const chapters = [{ id: '11' }, { id: '12' }, { id: '13' }]
    expect(resolveResumedChapter(chapters, null)).toBeNull()
    expect(resolveResumedChapter(chapters, { chapterId: '11', scrollRatio: 0, updatedAt: 100 })).toBeNull()
    expect(resolveResumedChapter(chapters, { chapterId: '11', scrollRatio: 0.35, updatedAt: 100 })).toEqual({
      chapterId: '11',
      index: 0,
      scrollRatio: 0.35
    })
    expect(resolveResumedChapter(chapters, { chapterId: '12', scrollRatio: 0, updatedAt: 100 })).toEqual({
      chapterId: '12',
      index: 1,
      scrollRatio: 0
    })
    expect(resolveResumedChapter(chapters, { chapterId: '999', scrollRatio: 0.7, updatedAt: 100 })).toBeNull()
  })

  it('converts between vertical scrollTop and normalized scrollRatio safely', () => {
    expect(computeScrollRatio(500, 1800, 800)).toBe(0.5)
    expect(computeScrollRatio(-20, 1800, 800)).toBe(0)
    expect(computeScrollRatio(2000, 1800, 800)).toBe(1)
    expect(computeScrollRatio(100, 600, 800)).toBe(0)

    expect(computeScrollTopFromRatio(0.5, 1800, 800)).toBe(500)
    expect(computeScrollTopFromRatio(1.5, 1800, 800)).toBe(1000)
    expect(computeScrollTopFromRatio(0.5, 600, 800)).toBe(0)
  })
})
