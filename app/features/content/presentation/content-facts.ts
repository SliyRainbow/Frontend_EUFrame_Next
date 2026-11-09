import type { ContentArticleDetail, MediaSource } from '../model/content-article'
import type { ContentFact } from '../model/content-facts'

const FORMATS: Record<string, string> = {
  'video/mp4': 'MP4', 'video/webm': 'WebM', 'video/quicktime': 'MOV', 'video/x-matroska': 'MKV', 'video/avi': 'AVI',
  'audio/mpeg': 'MP3', 'audio/flac': 'FLAC', 'audio/x-flac': 'FLAC', 'audio/wav': 'WAV', 'audio/x-wav': 'WAV',
  'audio/ogg': 'Ogg', 'audio/mp4': 'M4A', 'audio/aac': 'AAC', 'image/jpeg': 'JPEG', 'image/png': 'PNG',
  'image/gif': 'GIF', 'image/webp': 'WebP', 'image/avif': 'AVIF'
}

/** Inline work metadata from structured fields. Unknown values never become inferred credits or quality labels. */
export function contentFacts(article: ContentArticleDetail): ContentFact[] {
  const facts: ContentFact[] = []
  const text = (label: Extract<ContentFact, { kind: 'text' }>['label'], value: string | null | undefined) => {
    if (value?.trim()) facts.push({ kind: 'text', label, value: value.trim() })
  }
  const count = (label: Extract<ContentFact, { kind: 'count' }>['label'], value: number) => {
    if (value > 0) facts.push({ kind: 'count', label, value })
  }
  const formats = (sources: MediaSource[]) => {
    text('formats', [...new Set(sources.map(source => FORMATS[source.mimeType.toLowerCase()]).filter(Boolean))].join(' / '))
  }
  switch (article.content.kind) {
    case 'VIDEO': {
      const episodes = article.content.episodes
      const languages = [...new Set(episodes.flatMap(episode => episode.subtitles.map(subtitle => subtitle.languageTag.trim())).filter(Boolean))]
      if (languages.length) facts.push({ kind: 'languages', label: 'subtitles', values: languages })
      formats(episodes.map(episode => episode.source))
      if (episodes.length && episodes.every(episode => (episode.source.width ?? 0) > 0 && (episode.source.height ?? 0) > 0)) {
        text('resolution', [...new Set(episodes.map(episode => `${episode.source.width} × ${episode.source.height}`))].join(' / '))
      }
      break
    }
    case 'MUSIC': {
      const content = article.content
      if (content.albumTitle.trim() !== article.title.trim()) text('album', content.albumTitle)
      text('releaseDate', content.releaseDate)
      formats(content.tracks.map(track => track.source))
      count('lyricsTracks', content.tracks.filter(track => track.lyrics.some(lyrics => lyrics.contentText?.trim() || lyrics.source)).length)
      const discs = new Set(content.tracks.map(track => track.discNumber).filter(number => number > 0)).size
      if (discs > 1) count('discs', discs)
      break
    }
    case 'GALLERY': formats(article.content.images.map(image => image.source)); break
    case 'GAME':
      text('developer', article.content.developer)
      text('engine', article.content.engine)
      text('releaseDate', article.content.releaseDate)
      count('releases', article.content.releases.filter(release => release.packages.length || release.links.length).length)
      break
  }
  if (article.content.kind === 'GAME' || article.content.kind === 'LITERATURE' || article.content.kind === 'GALLERY') {
    const files = article.downloads?.resources.filter(resource => resource.policy !== 'DISABLED' && resource.kind !== 'IMAGE') ?? []
    count('downloadFiles', new Set(files.map(file => file.assetId)).size)
  }
  return facts
}
