export type ContentDraftType = 'VIDEO' | 'MUSIC'
export type ContentDraftStatus = 'DRAFT' | 'IN_REVIEW' | 'REJECTED' | 'PUBLISHED' | 'ARCHIVED'
export type ContentWriteStatus = 'DRAFT' | 'PUBLISHED'
export type ContentVisibility = 'PUBLIC' | 'MEMBERS_ONLY' | 'PRIVATE' | 'UNLISTED'
export type ContentRating = 'GENERAL' | 'TEEN' | 'MATURE' | 'ADULT'
export type SubtitleFormat = 'VTT' | 'SRT' | 'ASS' | 'SSA' | 'TTML'
export type LyricsFormat = 'PLAIN' | 'LRC' | 'TTML'

export interface VideoSubtitleDraft {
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

export interface MusicLyricsDraft {
  languageTag: string
  format: LyricsFormat
  contentText: string
  sourceAssetId: string
  offsetMs: number
  defaultLyrics: boolean
}

export interface MusicTrackDraft {
  trackId?: string
  title: string
  artist: string
  discNumber: number
  trackNumber: number
  audioAssetId: string
  coverAssetId: string
  lyrics: MusicLyricsDraft[]
}

interface ContentDraftBase {
  id: string | null
  version: number
  status: ContentDraftStatus
  visibility: ContentVisibility
  rating: ContentRating
  title: string
  summary: string
  bodyHtml: string
  coverAssetId: string
  tags: string[]
  /** 选中的子分类 term id（字符串，与其它 id 字段一致；后端按 type 与维度模式校验）。 */
  taxonomyTermIds: string[]
}

export interface VideoContentDraft extends ContentDraftBase {
  type: 'VIDEO'
  video: { episodes: VideoEpisodeDraft[] }
}

export interface MusicContentDraft extends ContentDraftBase {
  type: 'MUSIC'
  music: {
    albumTitle: string
    albumArtist: string
    releaseDate: string
    tracks: MusicTrackDraft[]
  }
}

export type ContentDraft = VideoContentDraft | MusicContentDraft

export interface ContentDraftValidationIssue {
  path: string
  code: 'required' | 'invalid' | 'too_long' | 'too_many' | 'duplicate'
}

export interface ContentDraftValidationResult {
  valid: boolean
  issues: ContentDraftValidationIssue[]
}

export interface ContentArticleWriteRequest {
  type: ContentDraftType
  status: ContentWriteStatus
  visibility: ContentVisibility
  rating: ContentRating
  title: string
  summary: string
  bodyHtml: string
  coverAssetId?: string
  tags: string[]
  taxonomyTermIds: string[]
  video?: {
    episodes: Array<{
      episodeId?: string
      title: string
      position: number
      videoAssetId: string
      posterAssetId?: string
      preview: boolean
      subtitles: Array<{
        assetId: string
        languageTag: string
        label: string
        format: SubtitleFormat
        defaultSubtitle: boolean
        position: number
      }>
    }>
  }
  music?: {
    albumTitle: string
    albumArtist: string
    releaseDate?: string
    tracks: Array<{
      trackId?: string
      title: string
      artist: string
      discNumber: number
      trackNumber: number
      position: number
      audioAssetId: string
      coverAssetId?: string
      lyrics: Array<{
        languageTag: string
        format: LyricsFormat
        contentText: string
        sourceAssetId?: string
        offsetMs: number
        defaultLyrics: boolean
      }>
    }>
  }
}

const POSITIVE_ID = /^[1-9]\d*$/
const LANGUAGE_TAG = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/

function baseDraft(): ContentDraftBase {
  return {
    id: null,
    version: 0,
    status: 'DRAFT',
    visibility: 'PUBLIC',
    rating: 'GENERAL',
    title: '',
    summary: '',
    bodyHtml: '',
    coverAssetId: '',
    tags: [],
    taxonomyTermIds: []
  }
}

export function createContentDraft(type: 'VIDEO'): VideoContentDraft
export function createContentDraft(type: 'MUSIC'): MusicContentDraft
export function createContentDraft(type: ContentDraftType): ContentDraft
export function createContentDraft(type: ContentDraftType): ContentDraft {
  if (type === 'VIDEO') return { ...baseDraft(), type, video: { episodes: [] } }
  return {
    ...baseDraft(),
    type,
    music: { albumTitle: '', albumArtist: '', releaseDate: '', tracks: [] }
  }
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

export function createMusicTrack(position = 0): MusicTrackDraft {
  return {
    title: '',
    artist: '',
    discNumber: 1,
    trackNumber: position + 1,
    audioAssetId: '',
    coverAssetId: '',
    lyrics: []
  }
}

function pushRequired(issues: ContentDraftValidationIssue[], path: string, value: string) {
  if (!value.trim()) issues.push({ path, code: 'required' })
}

function pushLength(issues: ContentDraftValidationIssue[], path: string, value: string, max: number) {
  if (value.trim().length > max) issues.push({ path, code: 'too_long' })
}

function pushId(issues: ContentDraftValidationIssue[], path: string, value: string, required: boolean) {
  const normalized = value.trim()
  if (!normalized) {
    if (required) issues.push({ path, code: 'required' })
    return
  }
  if (!POSITIVE_ID.test(normalized)) issues.push({ path, code: 'invalid' })
}

function validateCommon(draft: ContentDraft, issues: ContentDraftValidationIssue[]) {
  pushRequired(issues, 'title', draft.title)
  pushLength(issues, 'title', draft.title, 200)
  pushLength(issues, 'summary', draft.summary, 500)
  pushLength(issues, 'bodyHtml', draft.bodyHtml, 500_000)
  pushId(issues, 'coverAssetId', draft.coverAssetId, false)
  if (draft.tags.length > 30) issues.push({ path: 'tags', code: 'too_many' })
  const tags = draft.tags.map(tag => tag.trim().toLocaleLowerCase()).filter(Boolean)
  if (new Set(tags).size !== tags.length) issues.push({ path: 'tags', code: 'duplicate' })
  draft.tags.forEach((tag, index) => pushLength(issues, `tags.${index}`, tag, 60))
}

export function validateContentDraft(draft: ContentDraft, mode: 'draft' | 'submit' = 'draft'): ContentDraftValidationResult {
  const issues: ContentDraftValidationIssue[] = []
  validateCommon(draft, issues)

  if (draft.type === 'VIDEO') {
    if (draft.video.episodes.length > 100) issues.push({ path: 'video.episodes', code: 'too_many' })
    if (mode === 'submit' && draft.video.episodes.length === 0) issues.push({ path: 'video.episodes', code: 'required' })
    draft.video.episodes.forEach((episode, index) => {
      const path = `video.episodes.${index}`
      pushRequired(issues, `${path}.title`, episode.title)
      pushLength(issues, `${path}.title`, episode.title, 200)
      pushId(issues, `${path}.videoAssetId`, episode.videoAssetId, true)
      pushId(issues, `${path}.posterAssetId`, episode.posterAssetId, false)
      if (episode.episodeId) pushId(issues, `${path}.episodeId`, episode.episodeId, true)
      if (episode.subtitles.length > 50) issues.push({ path: `${path}.subtitles`, code: 'too_many' })
      episode.subtitles.forEach((subtitle, subtitleIndex) => {
        const subtitlePath = `${path}.subtitles.${subtitleIndex}`
        pushId(issues, `${subtitlePath}.assetId`, subtitle.assetId, true)
        if (!LANGUAGE_TAG.test(subtitle.languageTag.trim())) issues.push({ path: `${subtitlePath}.languageTag`, code: 'invalid' })
        pushLength(issues, `${subtitlePath}.label`, subtitle.label, 100)
      })
    })
  } else {
    pushLength(issues, 'music.albumTitle', draft.music.albumTitle, 200)
    pushLength(issues, 'music.albumArtist', draft.music.albumArtist, 200)
    if (draft.music.releaseDate && !/^\d{4}-\d{2}-\d{2}$/.test(draft.music.releaseDate)) issues.push({ path: 'music.releaseDate', code: 'invalid' })
    if (draft.music.tracks.length > 200) issues.push({ path: 'music.tracks', code: 'too_many' })
    if (mode === 'submit' && draft.music.tracks.length === 0) issues.push({ path: 'music.tracks', code: 'required' })
    const discTracks = new Set<string>()
    draft.music.tracks.forEach((track, index) => {
      const path = `music.tracks.${index}`
      pushRequired(issues, `${path}.title`, track.title)
      pushLength(issues, `${path}.title`, track.title, 200)
      pushLength(issues, `${path}.artist`, track.artist, 200)
      pushId(issues, `${path}.audioAssetId`, track.audioAssetId, true)
      pushId(issues, `${path}.coverAssetId`, track.coverAssetId, false)
      if (track.trackId) pushId(issues, `${path}.trackId`, track.trackId, true)
      if (!Number.isInteger(track.discNumber) || track.discNumber < 1 || track.discNumber > 1000) issues.push({ path: `${path}.discNumber`, code: 'invalid' })
      if (!Number.isInteger(track.trackNumber) || track.trackNumber < 1 || track.trackNumber > 1000) issues.push({ path: `${path}.trackNumber`, code: 'invalid' })
      const discTrack = `${track.discNumber}:${track.trackNumber}`
      if (discTracks.has(discTrack)) issues.push({ path: `${path}.trackNumber`, code: 'duplicate' })
      discTracks.add(discTrack)
      if (track.lyrics.length > 20) issues.push({ path: `${path}.lyrics`, code: 'too_many' })
      track.lyrics.forEach((lyrics, lyricsIndex) => {
        const lyricsPath = `${path}.lyrics.${lyricsIndex}`
        if (!LANGUAGE_TAG.test(lyrics.languageTag.trim())) issues.push({ path: `${lyricsPath}.languageTag`, code: 'invalid' })
        if (!lyrics.contentText.trim() && !lyrics.sourceAssetId.trim()) issues.push({ path: lyricsPath, code: 'required' })
        pushLength(issues, `${lyricsPath}.contentText`, lyrics.contentText, 200_000)
        pushId(issues, `${lyricsPath}.sourceAssetId`, lyrics.sourceAssetId, false)
      })
    })
  }

  return { valid: issues.length === 0, issues }
}

function optionalId(value: string): string | undefined {
  const normalized = value.trim()
  return normalized || undefined
}

export function normalizeDraftTags(tags: string[]): string[] {
  const seen = new Set<string>()
  return tags.map(tag => tag.trim()).filter((tag) => {
    const key = tag.toLocaleLowerCase()
    if (!tag || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function serializeContentDraft(draft: ContentDraft, status: ContentWriteStatus): ContentArticleWriteRequest {
  const common = {
    type: draft.type,
    status,
    visibility: draft.visibility,
    rating: draft.rating,
    title: draft.title.trim(),
    summary: draft.summary.trim(),
    bodyHtml: draft.bodyHtml,
    ...(optionalId(draft.coverAssetId) ? { coverAssetId: optionalId(draft.coverAssetId) } : {}),
    tags: normalizeDraftTags(draft.tags),
    taxonomyTermIds: [...new Set((draft.taxonomyTermIds ?? []).filter(id => id && id.trim()))]
  }

  if (draft.type === 'VIDEO') {
    return {
      ...common,
      type: 'VIDEO',
      video: {
        episodes: draft.video.episodes.map((episode, position) => ({
          ...(episode.episodeId ? { episodeId: episode.episodeId.trim() } : {}),
          title: episode.title.trim(),
          position,
          videoAssetId: episode.videoAssetId.trim(),
          ...(optionalId(episode.posterAssetId) ? { posterAssetId: optionalId(episode.posterAssetId) } : {}),
          preview: episode.preview,
          subtitles: episode.subtitles.map((subtitle, subtitlePosition) => ({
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
  }

  return {
    ...common,
    type: 'MUSIC',
    music: {
      albumTitle: draft.music.albumTitle.trim(),
      albumArtist: draft.music.albumArtist.trim(),
      ...(draft.music.releaseDate ? { releaseDate: draft.music.releaseDate } : {}),
      tracks: draft.music.tracks.map((track, position) => ({
        ...(track.trackId ? { trackId: track.trackId.trim() } : {}),
        title: track.title.trim(),
        artist: track.artist.trim(),
        discNumber: track.discNumber,
        trackNumber: track.trackNumber,
        position,
        audioAssetId: track.audioAssetId.trim(),
        ...(optionalId(track.coverAssetId) ? { coverAssetId: optionalId(track.coverAssetId) } : {}),
        lyrics: track.lyrics.map(lyrics => ({
          languageTag: lyrics.languageTag.trim(),
          format: lyrics.format,
          contentText: lyrics.contentText,
          ...(optionalId(lyrics.sourceAssetId) ? { sourceAssetId: optionalId(lyrics.sourceAssetId) } : {}),
          offsetMs: lyrics.offsetMs,
          defaultLyrics: lyrics.defaultLyrics
        }))
      }))
    }
  }
}

export function cloneContentDraft<T extends ContentDraft>(draft: T): T {
  return JSON.parse(JSON.stringify(draft)) as T
}
