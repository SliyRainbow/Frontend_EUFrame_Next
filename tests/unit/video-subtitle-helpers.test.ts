import { describe, expect, it } from 'vitest'
import {
  applySubtitleLanguageChange,
  buildSubtitleLanguageOptions,
  defaultSubtitleLabelForLanguage,
  mergeReplacedSubtitleMetadata,
  removeSubtitleTrackWithFallback,
  type SubtitleLanguageOption
} from '../../app/features/content/model/videoSubtitleHelpers'
import type { VideoSubtitleDraft } from '../../app/features/content/model/videoDraft'

const BASE_OPTIONS: readonly SubtitleLanguageOption[] = [
  { value: 'zh-CN', label: '简体中文' },
  { value: 'zh-TW', label: '繁體中文' },
  { value: 'en', label: 'English' },
  { value: 'ja', label: '日本語' },
  { value: 'und', label: '未指定' }
]

function makeTrack(overrides: Partial<VideoSubtitleDraft> = {}): VideoSubtitleDraft {
  return {
    assetId: 'sub-1',
    languageTag: 'zh-CN',
    label: '简体中文',
    format: 'SRT',
    defaultSubtitle: true,
    ...overrides
  }
}

describe('videoSubtitleHelpers', () => {
  describe('defaultSubtitleLabelForLanguage', () => {
    it('resolves known language codes case-insensitively and ignores surrounding whitespace', () => {
      expect(defaultSubtitleLabelForLanguage('zh-CN', BASE_OPTIONS)).toBe('简体中文')
      expect(defaultSubtitleLabelForLanguage(' zh-cn ', BASE_OPTIONS)).toBe('简体中文')
      expect(defaultSubtitleLabelForLanguage('EN', BASE_OPTIONS)).toBe('English')
    })

    it('returns the fallback label for und, blank, or unknown codes', () => {
      expect(defaultSubtitleLabelForLanguage('und', BASE_OPTIONS)).toBe('')
      expect(defaultSubtitleLabelForLanguage(' UND ', BASE_OPTIONS, 'Custom Fallback')).toBe('Custom Fallback')
      expect(defaultSubtitleLabelForLanguage('pt-BR', BASE_OPTIONS)).toBe('')
      expect(defaultSubtitleLabelForLanguage('pt-BR', BASE_OPTIONS, 'Unknown')).toBe('Unknown')
      expect(defaultSubtitleLabelForLanguage('   ', BASE_OPTIONS, 'Empty')).toBe('Empty')
    })
  })

  describe('buildSubtitleLanguageOptions', () => {
    it('returns a shallow copy of base options when currentCode is already present or empty', () => {
      const result = buildSubtitleLanguageOptions('zh-cn', BASE_OPTIONS)
      expect(result).toEqual(BASE_OPTIONS)
      expect(result).not.toBe(BASE_OPTIONS)

      expect(buildSubtitleLanguageOptions('   ', BASE_OPTIONS)).toEqual(BASE_OPTIONS)
    })

    it('prepends custom language codes without mutating baseOptions', () => {
      const result = buildSubtitleLanguageOptions(' pt-BR ', BASE_OPTIONS)
      expect(result[0]).toEqual({ value: 'pt-BR', label: 'pt-BR' })
      expect(result.slice(1)).toEqual(BASE_OPTIONS)
      expect(BASE_OPTIONS).toHaveLength(5)
    })
  })

  describe('applySubtitleLanguageChange', () => {
    it('syncs the label when it is empty or matches the previous language auto-label', () => {
      const autoTrack = makeTrack({ languageTag: 'zh-CN', label: '简体中文' })
      const updated = applySubtitleLanguageChange(autoTrack, 'en', BASE_OPTIONS)
      expect(updated).toEqual({ ...autoTrack, languageTag: 'en', label: 'English' })
      expect(autoTrack.languageTag).toBe('zh-CN')
      expect(autoTrack.label).toBe('简体中文')

      const emptyLabelTrack = makeTrack({ languageTag: 'zh-CN', label: '   ' })
      expect(applySubtitleLanguageChange(emptyLabelTrack, 'ja', BASE_OPTIONS)).toEqual({
        ...emptyLabelTrack,
        languageTag: 'ja',
        label: '日本語'
      })

      expect(applySubtitleLanguageChange(autoTrack, 'und', BASE_OPTIONS)).toEqual({
        ...autoTrack,
        languageTag: 'und',
        label: ''
      })
    })

    it('preserves user-customized labels when switching languages', () => {
      const customTrack = makeTrack({ languageTag: 'zh-CN', label: '导演评论字幕' })
      const updated = applySubtitleLanguageChange(customTrack, 'en', BASE_OPTIONS)
      expect(updated).toEqual({ ...customTrack, languageTag: 'en', label: '导演评论字幕' })
    })
  })

  describe('mergeReplacedSubtitleMetadata', () => {
    it('merges inferred assetId, format, languageTag, and auto-label when label is empty or auto-generated', () => {
      const existing = makeTrack({ assetId: 'old', languageTag: 'zh-CN', label: '简体中文', format: 'SRT' })
      const merged = mergeReplacedSubtitleMetadata(
        existing,
        { assetId: 'new-1', format: 'VTT', languageTag: 'en' },
        BASE_OPTIONS
      )

      expect(merged).toEqual({
        ...existing,
        assetId: 'new-1',
        format: 'VTT',
        languageTag: 'en',
        label: 'English'
      })
      expect(existing.assetId).toBe('old')
    })

    it('applies bilingualLabel when inferred metadata is bilingual and label is replaceable', () => {
      const existing = makeTrack({ assetId: '', languageTag: 'zh-CN', label: '' })
      const merged = mergeReplacedSubtitleMetadata(
        existing,
        { assetId: 'new-2', format: 'ASS', languageTag: 'zh-CN', bilingual: true, bilingualLabel: '中英双语' },
        BASE_OPTIONS
      )

      expect(merged).toEqual({
        ...existing,
        assetId: 'new-2',
        format: 'ASS',
        languageTag: 'zh-CN',
        label: '中英双语'
      })
    })

    it('falls back to default language label when bilingual is true without bilingualLabel', () => {
      const existing = makeTrack({ assetId: '', languageTag: 'zh-CN', label: '' })
      const merged = mergeReplacedSubtitleMetadata(
        existing,
        { assetId: 'new-3', format: 'ASS', languageTag: 'zh-CN', bilingual: true },
        BASE_OPTIONS
      )

      expect(merged.label).toBe('简体中文')
    })

    it('preserves custom labels while still updating assetId, format, and languageTag', () => {
      const existing = makeTrack({ assetId: 'old', languageTag: 'zh-CN', label: '特效双语字幕', format: 'SRT' })
      const merged = mergeReplacedSubtitleMetadata(
        existing,
        { assetId: 'new-4', format: 'ASS', languageTag: 'ja', bilingual: true, bilingualLabel: '中英双语' },
        BASE_OPTIONS
      )

      expect(merged).toEqual({
        ...existing,
        assetId: 'new-4',
        format: 'ASS',
        languageTag: 'ja',
        label: '特效双语字幕'
      })
    })

    it('keeps existing format and languageTag when inferred metadata omits them', () => {
      const existing = makeTrack({ assetId: 'old', languageTag: 'en', label: 'English', format: 'VTT' })
      const merged = mergeReplacedSubtitleMetadata(
        existing,
        { assetId: 'new-5' },
        BASE_OPTIONS
      )

      expect(merged).toEqual({
        ...existing,
        assetId: 'new-5',
        format: 'VTT',
        languageTag: 'en',
        label: 'English'
      })
    })
  })

  describe('removeSubtitleTrackWithFallback', () => {
    it('promotes the first remaining track to default when removing the only default track', () => {
      const tracks = [
        makeTrack({ assetId: '1', defaultSubtitle: true }),
        makeTrack({ assetId: '2', defaultSubtitle: false }),
        makeTrack({ assetId: '3', defaultSubtitle: false })
      ]

      const next = removeSubtitleTrackWithFallback(tracks, 0)
      expect(next.map(item => [item.assetId, item.defaultSubtitle])).toEqual([
        ['2', true],
        ['3', false]
      ])
      expect(tracks[1]!.defaultSubtitle).toBe(false)
    })

    it('keeps existing defaults unchanged when removing a non-default track or one of multiple defaults', () => {
      const tracks = [
        makeTrack({ assetId: '1', languageTag: 'zh-CN', defaultSubtitle: true }),
        makeTrack({ assetId: '2', languageTag: 'en', defaultSubtitle: true }),
        makeTrack({ assetId: '3', languageTag: 'ja', defaultSubtitle: false })
      ]

      expect(removeSubtitleTrackWithFallback(tracks, 2).map(item => [item.assetId, item.defaultSubtitle])).toEqual([
        ['1', true],
        ['2', true]
      ])

      expect(removeSubtitleTrackWithFallback(tracks, 0).map(item => [item.assetId, item.defaultSubtitle])).toEqual([
        ['2', true],
        ['3', false]
      ])
    })

    it('returns an empty array when removing the last remaining track', () => {
      expect(removeSubtitleTrackWithFallback([makeTrack()], 0)).toEqual([])
    })
  })
})
