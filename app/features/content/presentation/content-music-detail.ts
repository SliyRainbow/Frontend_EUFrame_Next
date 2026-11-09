import { contentFacts } from './content-facts'
import type { ContentArticleDetail, MusicLyrics, MusicTrack } from '../model/content-article'
import type { MusicDetailDTO, MusicMediaSource } from '../model/music-detail'
import type { MusicLyricsSource } from '../../../types/music'
import {
  buildContentActions,
  formatContentCount,
  formatContentDate,
  formatMediaDuration,
  totalMediaDuration,
  mapContentAuthor
} from './content-detail-presentation'
import { buildDownloadManifest } from './content-download-manifest'

function mapLyrics(lyrics: MusicLyrics[]): MusicLyricsSource | null {
  const candidate = [...lyrics]
    .sort((left, right) => Number(right.defaultLyrics) - Number(left.defaultLyrics))
    .find(item => (item.format === 'PLAIN' || item.format === 'LRC') && Boolean(item.contentText?.trim() || item.source?.url))
  if (!candidate) return null
  return {
    format: candidate.format === 'LRC' ? 'lrc' : 'plain',
    ...(candidate.contentText?.trim() ? { content: candidate.contentText.trim() } : {}),
    ...(candidate.source?.url ? { url: candidate.source.url } : {}),
    ...(candidate.offsetMs ? { offsetMs: candidate.offsetMs } : {})
  }
}

function mapTrack(track: MusicTrack): MusicMediaSource {
  return {
    id: track.id,
    title: track.title,
    sourceUrl: track.source.url,
    // 老站迁来的曲目没记时长：留空不显示，免得写成 00:00
    duration: track.source.durationMs ? formatMediaDuration(track.source.durationMs) : '',
    fileName: '',
    mimeType: track.source.mimeType,
    downloadUrl: track.source.url
  }
}

export function mapContentArticleToMusicDetail(article: ContentArticleDetail): MusicDetailDTO {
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
  return {
    id: article.id,
    type: 'MUSIC',
    title: article.title,
    artist,
    album,
    publishedAt: formatContentDate(article.publishedAt),
    views: formatContentCount(article.stats.views),
    likes: formatContentCount(article.stats.likes),
    liked: false,
    collected: false,
    description: article.bodyHtml || article.summary,
    tags: [...article.tags], facts: contentFacts(article),
    taxonomy: [...article.taxonomy],
    coverUrl: article.cover?.url ?? firstTrack?.cover?.url ?? '',
    audioSources: tracks.map(mapTrack),
    totalDuration: totalMediaDuration(tracks.map(track => track.source)),
    author: mapContentAuthor(article),
    actions: buildContentActions(article, downloadGroups.length > 0),
    comments: [],
    recommendations: [],
    lyrics: firstLyrics,
    lyricsByTrackId,
    downloadGroups
  }
}
