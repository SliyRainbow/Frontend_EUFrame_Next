import {
  DEFAULT_READER_PREFERENCES,
  isDefaultReaderPreferences,
  normalizeReaderPreferences,
  normalizeReadingProgressMap,
  recordWorkChapterProgress,
  resolveReaderTypographyVars
} from '../../app/features/content/model/literature-reader-preferences'

describe('literature reader preferences model', () => {
  it('normalizes partial or malformed preferences back to safe defaults', () => {
    expect(normalizeReaderPreferences(null)).toEqual(DEFAULT_READER_PREFERENCES)
    expect(normalizeReaderPreferences({
      fontFamily: 'serif',
      fontSize: 'huge',
      lineSpacing: 'relaxed',
      pageWidth: 'wide'
    })).toEqual({
      fontFamily: 'serif',
      fontSize: 'md',
      lineSpacing: 'relaxed',
      pageWidth: 'wide'
    })
    expect(isDefaultReaderPreferences({ ...DEFAULT_READER_PREFERENCES })).toBe(true)
    expect(isDefaultReaderPreferences({ ...DEFAULT_READER_PREFERENCES, pageWidth: 'wide' })).toBe(false)
  })

  it('maps typography and column width settings to scoped CSS variables', () => {
    const vars = resolveReaderTypographyVars({
      fontFamily: 'serif',
      fontSize: 'lg',
      lineSpacing: 'relaxed',
      pageWidth: 'wide'
    })
    expect(vars['--reader-font-family']).toContain('Noto Serif SC')
    expect(vars['--reader-font-size']).toBe('1.25rem')
    expect(vars['--reader-line-height']).toBe('2.16')
    expect(vars['--reader-max-width']).toBe('76rem')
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
    expect(map['1']).toBeUndefined()
  })
})
