import {
  LANGUAGE_TAG,
  optionalId,
  pushId,
  pushLength,
  pushRequired,
  type ContentDraftValidationIssue,
  type ContentDraftValidationMode
} from './content-draft-rules'

export type SubtitleFormat = 'VTT' | 'SRT' | 'ASS' | 'SSA' | 'TTML'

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
  preview: boolean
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
    preview: boolean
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

export function createVideoEpisode(position = 0): VideoEpisodeDraft {
  return {
    title: '',
    videoAssetId: '',
    posterAssetId: '',
    preview: position === 0,
    subtitles: []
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
    episode.subtitles.forEach((subtitle, subtitleIndex) => {
      const subtitlePath = `${path}.subtitles.${subtitleIndex}`
      if (subtitle.subtitleId) pushId(issues, `${subtitlePath}.subtitleId`, subtitle.subtitleId, true)
      pushId(issues, `${subtitlePath}.assetId`, subtitle.assetId, true)
      if (!LANGUAGE_TAG.test(subtitle.languageTag.trim())) issues.push({ path: `${subtitlePath}.languageTag`, code: 'invalid' })
      pushLength(issues, `${subtitlePath}.label`, subtitle.label, 100)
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
      preview: episode.preview,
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
