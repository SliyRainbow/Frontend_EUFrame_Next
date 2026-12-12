import {
  LANGUAGE_TAG,
  optionalId,
  pushId,
  pushLength,
  pushRequired,
  type ContentDraftValidationIssue,
  type ContentDraftValidationMode
} from './draftRules'

export type LyricsFormat = 'PLAIN' | 'LRC'

export interface MusicLyricsDraft {
  lyricsId?: string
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

export interface MusicContent {
  albumTitle: string
  albumArtist: string
  releaseDate: string
  tracks: MusicTrackDraft[]
}

export interface MusicWritePayload {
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
      lyricsId?: string
      languageTag: string
      format: LyricsFormat
      contentText: string
      sourceAssetId?: string
      offsetMs: number
      defaultLyrics: boolean
    }>
  }>
}

export function createMusicContent(): MusicContent {
  return { albumTitle: '', albumArtist: '', releaseDate: '', tracks: [] }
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

/** 根据直传歌词文件名推断格式：.lrc 解析为时间轴歌词，其余（.txt）作为纯文本歌词。 */
export function inferLyricsFormatFromFilename(filename: string): LyricsFormat {
  return filename.trim().toLowerCase().endsWith('.lrc') ? 'LRC' : 'PLAIN'
}

export function validateMusicContent(music: MusicContent, mode: ContentDraftValidationMode, issues: ContentDraftValidationIssue[]) {
  pushLength(issues, 'music.albumTitle', music.albumTitle, 200)
  pushLength(issues, 'music.albumArtist', music.albumArtist, 200)
  if (music.releaseDate && !/^\d{4}-\d{2}-\d{2}$/.test(music.releaseDate)) issues.push({ path: 'music.releaseDate', code: 'invalid' })
  if (music.tracks.length > 200) issues.push({ path: 'music.tracks', code: 'too_many' })
  if (mode === 'submit' && music.tracks.length === 0) issues.push({ path: 'music.tracks', code: 'required' })
  const discTracks = new Set<string>()
  music.tracks.forEach((track, index) => {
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
      if (lyrics.lyricsId) pushId(issues, `${lyricsPath}.lyricsId`, lyrics.lyricsId, true)
      if (!LANGUAGE_TAG.test(lyrics.languageTag.trim())) issues.push({ path: `${lyricsPath}.languageTag`, code: 'invalid' })
      if (!lyrics.contentText.trim() && !lyrics.sourceAssetId.trim()) issues.push({ path: lyricsPath, code: 'required' })
      pushLength(issues, `${lyricsPath}.contentText`, lyrics.contentText, 200_000)
      pushId(issues, `${lyricsPath}.sourceAssetId`, lyrics.sourceAssetId, false)
    })
  })
}

export function serializeMusicContent(music: MusicContent): MusicWritePayload {
  return {
    albumTitle: music.albumTitle.trim(),
    albumArtist: music.albumArtist.trim(),
    ...(music.releaseDate ? { releaseDate: music.releaseDate } : {}),
    tracks: music.tracks.map((track, position) => ({
      ...(track.trackId ? { trackId: track.trackId.trim() } : {}),
      title: track.title.trim(),
      artist: track.artist.trim(),
      discNumber: track.discNumber,
      trackNumber: track.trackNumber,
      position,
      audioAssetId: track.audioAssetId.trim(),
      ...(optionalId(track.coverAssetId) ? { coverAssetId: optionalId(track.coverAssetId) } : {}),
      lyrics: track.lyrics.map(lyrics => ({
        ...(lyrics.lyricsId ? { lyricsId: lyrics.lyricsId.trim() } : {}),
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
