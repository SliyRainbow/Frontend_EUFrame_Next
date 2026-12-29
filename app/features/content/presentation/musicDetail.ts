import type { ContentArticleDetail, MusicLyrics, MusicTrack } from '../model/article'
import type { MusicDetailDTO, MusicMediaSource } from '../model/musicDetail'
import type { MusicLyricsSource } from '../../../types/music'
import {
  buildContentActions,
  formatContentCount,
  formatContentDate,
  formatMediaDuration,
  mapContentAuthor
} from './detailPresentation'
import { buildDownloadManifest } from './downloadManifest'

function mapLyrics(lyrics: MusicLyrics[]): MusicLyricsSource | null {
  const candidate = [...lyrics]
    .sort((left, right) => Number(right.defaultLyrics) - Number(left.defaultLyrics))
    .find(item => Boolean(item.contentText?.trim() || item.source?.url))
  if (!candidate) return null
  return {
    format: candidate.format === 'LRC' ? 'lrc' : 'plain',
    ...(candidate.contentText?.trim() ? { content: candidate.contentText.trim() } : {}),
    ...(candidate.source?.url ? { url: candidate.source.url } : {}),
    ...(candidate.offsetMs ? { offsetMs: candidate.offsetMs } : {})
  }
}

function mapTrack(track: MusicTrack): MusicMediaSource {
  const trackArtist = track.artist.trim()
  const trackCoverUrl = track.cover?.url ?? ''
  return {
    id: track.id,
    title: track.title,
    sourceUrl: track.source.url,
    // 老站迁来的曲目没记时长：留空不显示，免得写成 00:00
    duration: track.source.durationMs ? formatMediaDuration(track.source.durationMs) : '',
    fileName: '',
    mimeType: track.source.mimeType,
    downloadUrl: track.source.url,
    ...(trackArtist ? { artist: trackArtist } : {}),
    ...(trackCoverUrl ? { coverUrl: trackCoverUrl } : {})
  }
}

export function mapContentArticleToMusicDetail(article: ContentArticleDetail, locale = 'zh-CN'): MusicDetailDTO {
  if (article.type !== 'MUSIC' || article.content.kind !== 'MUSIC') {
    throw new Error('内容不是音乐文章')
  }
  const tracks = article.content.tracks
  const downloadGroups = buildDownloadManifest(article)
  const lyricsByTrackId = Object.fromEntries(tracks.flatMap((track) => {
    const lyrics = mapLyrics(track.lyrics)
    return lyrics ? [[track.id, lyrics]] : []
  }))
  const firstTrack = tracks[0]
  const firstLyrics = firstTrack ? lyricsByTrackId[firstTrack.id] ?? null : null
  const artist = article.content.albumArtist.trim() || firstTrack?.artist.trim() || ''
  const album = article.content.albumTitle.trim()
  const releaseDate = article.content.releaseDate?.trim() ?? ''
  return {
    id: article.id,
    type: 'MUSIC',
    title: article.title,
    artist,
    album,
    releaseDate,
    publishedAt: formatContentDate(article.publishedAt),
    views: formatContentCount(article.stats.views, locale),
    likes: formatContentCount(article.stats.likes, locale),
    liked: false,
    collected: false,
    summary: article.summary,
    description: article.bodyHtml,
    tags: [...article.tags],
    taxonomy: [...article.taxonomy],
    coverUrl: article.cover?.url ?? firstTrack?.cover?.url ?? '',
    audioSources: tracks.map(mapTrack),
    author: mapContentAuthor(article, locale),
    actions: buildContentActions(article, downloadGroups.length > 0, locale),
    comments: [],
    recommendations: [],
    lyrics: firstLyrics,
    lyricsByTrackId,
    downloadGroups
  }
}
