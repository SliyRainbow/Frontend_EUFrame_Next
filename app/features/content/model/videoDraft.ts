import {
  LANGUAGE_TAG,
  optionalId,
  pushId,
  pushLength,
  pushRequired,
  type ContentDraftValidationIssue,
  type ContentDraftValidationMode
} from './draftRules'

export type SubtitleFormat = 'VTT' | 'SRT' | 'ASS' | 'SSA'

export const SUBTITLE_LANGUAGE_CODES = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'ru', 'es', 'fr', 'de', 'und'] as const
export type SubtitleLanguageCode = (typeof SUBTITLE_LANGUAGE_CODES)[number]

export interface VideoSubtitleDraft {
  subtitleId?: string
  assetId: string
  languageTag: string
  label: string
  format: SubtitleFormat
  defaultSubtitle: boolean
}

export interface VideoEpisodeDraft {
  episodeId?: string
  title: string
  videoAssetId: string
  posterAssetId: string
  subtitles: VideoSubtitleDraft[]
}

export interface VideoContent {
  episodes: VideoEpisodeDraft[]
}

export interface VideoWritePayload {
  episodes: Array<{
    episodeId?: string
    title: string
    position: number
    videoAssetId: string
    posterAssetId?: string
    subtitles: Array<{
      subtitleId?: string
      assetId: string
      languageTag: string
      label: string
      format: SubtitleFormat
      defaultSubtitle: boolean
      position: number
    }>
  }>
}

export function createVideoContent(): VideoContent {
  return { episodes: [] }
}

export function createVideoEpisode(): VideoEpisodeDraft {
  return {
    title: '',
    videoAssetId: '',
    posterAssetId: '',
    subtitles: []
  }
}

/** 创建一条新的分集字幕草稿：优先分配尚未使用的常用语种，首条字幕默认开启。 */
export function createVideoSubtitle(existing: readonly VideoSubtitleDraft[] = []): VideoSubtitleDraft {
  const used = new Set(existing.map(item => item.languageTag.trim().toLowerCase()))
  const nextLanguage = SUBTITLE_LANGUAGE_CODES.find(code => !used.has(code.toLowerCase())) ?? 'und'
  const hasDefault = existing.some(item => item.defaultSubtitle)
  return {
    assetId: '',
    languageTag: nextLanguage,
    label: '',
    format: 'SRT',
    defaultSubtitle: !hasDefault
  }
}

/** 根据字幕文件名推断播放器格式与语种标记，减少创作者手工选择成本。 */
export function inferSubtitleMetadataFromFilename(filename: string): {
  format?: SubtitleFormat
  languageTag?: SubtitleLanguageCode
  bilingual?: boolean
} {
  const lower = filename.trim().toLowerCase()
  const dot = lower.lastIndexOf('.')
  const ext = dot >= 0 ? lower.slice(dot + 1) : ''
  const stem = dot >= 0 ? lower.slice(0, dot) : lower
  const format: SubtitleFormat | undefined = ext === 'vtt'
    ? 'VTT'
    : ext === 'srt'
      ? 'SRT'
      : ext === 'ass'
        ? 'ASS'
        : ext === 'ssa'
          ? 'SSA'
          : undefined

  const bilingual = /(?:双语|bilingual|chs[_&-]?eng|cht[_&-]?eng|zh[_&-]?en)/i.test(stem)
  let languageTag: SubtitleLanguageCode | undefined
  if (/(?:^|[._\-\s[\]()])(?:zh-cn|zh-hans|chs|sc|gb|简|简体)(?:$|[._\-\s[\]()])/i.test(stem) || /简体|简中/.test(stem)) {
    languageTag = 'zh-CN'
  } else if (/(?:^|[._\-\s[\]()])(?:zh-tw|zh-hk|zh-hant|cht|tc|big5|繁|繁體|繁体)(?:$|[._\-\s[\]()])/i.test(stem) || /繁體|繁体|繁中/.test(stem)) {
    languageTag = 'zh-TW'
  } else if (/(?:^|[._\-\s[\]()])(?:en|eng|en-us|en-gb|english)(?:$|[._\-\s[\]()])/i.test(stem) && !bilingual) {
    languageTag = 'en'
  } else if (/(?:^|[._\-\s[\]()])(?:ja|jp|jpn|japanese)(?:$|[._\-\s[\]()])/i.test(stem) || /日本|日文|日语/.test(stem)) {
    languageTag = 'ja'
  } else if (/(?:^|[._\-\s[\]()])(?:ko|kr|kor|korean)(?:$|[._\-\s[\]()])/i.test(stem) || /韩文|韩语/.test(stem)) {
    languageTag = 'ko'
  } else if (bilingual) {
    languageTag = 'zh-CN'
  }

  return {
    ...(format ? { format } : {}),
    ...(languageTag ? { languageTag } : {}),
    ...(bilingual ? { bilingual: true } : {})
  }
}

export function validateVideoContent(video: VideoContent, mode: ContentDraftValidationMode, issues: ContentDraftValidationIssue[]) {
  if (video.episodes.length > 100) issues.push({ path: 'video.episodes', code: 'too_many' })
  if (mode === 'submit' && video.episodes.length === 0) issues.push({ path: 'video.episodes', code: 'required' })
  video.episodes.forEach((episode, index) => {
    const path = `video.episodes.${index}`
    pushRequired(issues, `${path}.title`, episode.title)
    pushLength(issues, `${path}.title`, episode.title, 200)
    pushId(issues, `${path}.videoAssetId`, episode.videoAssetId, true)
    pushId(issues, `${path}.posterAssetId`, episode.posterAssetId, false)
    if (episode.episodeId) pushId(issues, `${path}.episodeId`, episode.episodeId, true)
    if (episode.subtitles.length > 50) issues.push({ path: `${path}.subtitles`, code: 'too_many' })
    const seenLanguageAssets = new Set<string>()
    const seenDefaultLanguages = new Set<string>()
    episode.subtitles.forEach((subtitle, subtitleIndex) => {
      const subtitlePath = `${path}.subtitles.${subtitleIndex}`
      if (subtitle.subtitleId) pushId(issues, `${subtitlePath}.subtitleId`, subtitle.subtitleId, true)
      pushId(issues, `${subtitlePath}.assetId`, subtitle.assetId, true)
      const trimmedLang = subtitle.languageTag.trim()
      const langKey = trimmedLang.toLowerCase()
      if (!LANGUAGE_TAG.test(trimmedLang)) issues.push({ path: `${subtitlePath}.languageTag`, code: 'invalid' })
      pushLength(issues, `${subtitlePath}.label`, subtitle.label, 100)
      if (subtitle.assetId.trim() && langKey) {
        const pairKey = `${langKey}:${subtitle.assetId.trim()}`
        if (seenLanguageAssets.has(pairKey)) issues.push({ path: `${subtitlePath}.assetId`, code: 'duplicate' })
        seenLanguageAssets.add(pairKey)
      }
      if (subtitle.defaultSubtitle && langKey) {
        if (seenDefaultLanguages.has(langKey)) issues.push({ path: `${subtitlePath}.languageTag`, code: 'duplicate' })
        seenDefaultLanguages.add(langKey)
      }
    })
  })
}

export function serializeVideoContent(video: VideoContent): VideoWritePayload {
  return {
    episodes: video.episodes.map((episode, position) => ({
      ...(episode.episodeId ? { episodeId: episode.episodeId.trim() } : {}),
      title: episode.title.trim(),
      position,
      videoAssetId: episode.videoAssetId.trim(),
      ...(optionalId(episode.posterAssetId) ? { posterAssetId: optionalId(episode.posterAssetId) } : {}),
      subtitles: episode.subtitles.map((subtitle, subtitlePosition) => ({
        ...(subtitle.subtitleId ? { subtitleId: subtitle.subtitleId.trim() } : {}),
        assetId: subtitle.assetId.trim(),
        languageTag: subtitle.languageTag.trim(),
        label: subtitle.label.trim(),
        format: subtitle.format,
        defaultSubtitle: subtitle.defaultSubtitle,
        position: subtitlePosition
      }))
    }))
  }
}
