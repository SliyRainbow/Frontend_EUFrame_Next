import { safeImageUrl, safeMediaUrl } from '../../../composables/ui/useSafeUrl'
import { unwrap, type ApiResult } from '../../../services/http'
import type { ArticleTypedContent, ContentArticleDetail, ContentArticleType, MediaSource } from '../model/content-article'

type ApiId = string | number

export interface ApiMediaSource {
  id: ApiId
  url: string
  mimeType: string
  byteSize: number
  durationMs: number | null
  width: number | null
  height: number | null
}

interface ApiVideoContent {
  kind: 'VIDEO'
  episodes: Array<{
    id: ApiId
    title: string
    position: number
    preview: boolean
    source: ApiMediaSource
    poster: ApiMediaSource | null
    subtitles: Array<{ id: ApiId; languageTag: string; label: string | null; format: 'VTT' | 'SRT' | 'ASS' | 'SSA' | 'TTML'; defaultSubtitle: boolean; position: number; source: ApiMediaSource }>
  }>
}

interface ApiMusicContent {
  kind: 'MUSIC'
  albumTitle: string | null
  albumArtist: string | null
  releaseDate: string | null
  tracks: Array<{
    id: ApiId
    title: string
    artist: string | null
    discNumber: number
    trackNumber: number
    position: number
    source: ApiMediaSource
    cover: ApiMediaSource | null
    lyrics: Array<{ id: ApiId; languageTag: string; format: 'PLAIN' | 'LRC' | 'TTML'; contentText: string | null; source: ApiMediaSource | null; offsetMs: number; defaultLyrics: boolean }>
  }>
}

type ApiTypedContent = ApiVideoContent | ApiMusicContent
  | { kind: 'LITERATURE'; wordCount: number; readingMinutes: number }
  | { kind: 'GALLERY'; layoutStyle: 'MASONRY' | 'GRID' | 'SLIDESHOW'; images: Array<{ id: ApiId; position: number; title: string | null; caption: string | null; altText: string | null; source: ApiMediaSource; thumbnail: ApiMediaSource | null }> }
  | { kind: 'GAME'; developer: string | null; engine: string | null; releaseDate: string | null; packages: Array<{ id: ApiId; platform: string; architecture: string; versionName: string | null; position: number; source: ApiMediaSource }> }

export interface ApiContentArticleDetail {
  id: ApiId
  authorId: ApiId
  type: ContentArticleType
  status: ContentArticleDetail['status']
  visibility: ContentArticleDetail['visibility']
  slug: string | null
  title: string
  summary: string | null
  bodyHtml: string
  rating: ContentArticleDetail['rating']
  publishedAt: string | null
  updatedAt: string
  version: number
  tags: string[]
  taxonomy?: Array<{
    dimensionKey: string
    dimensionNameZh: string
    dimensionNameEn: string
    termId: ApiId
    termKey: string
    termNameZh: string
    termNameEn: string
  }> | null
  cover: ApiMediaSource | null
  author: { id: ApiId; displayName: string; avatarUrl: string | null } | null
  stats: { views: number; likes: number; comments: number; favorites: number }
  content: ApiTypedContent
}

export interface ContentArticleFetchOptions {
  baseURL?: string
  signal?: AbortSignal
  fetcher?: <T>(url: string, options?: { baseURL?: string; signal?: AbortSignal; credentials?: 'include' }) => Promise<ApiResult<T>>
}

function id(value: ApiId): string {
  const normalized = String(value)
  if (!normalized) throw new Error('内容 ID 不能为空')
  return normalized
}

function media(source: ApiMediaSource | null, image = false): MediaSource | null {
  if (!source) return null
  const url = image ? safeImageUrl(source.url) : safeMediaUrl(source.url)
  return {
    id: id(source.id),
    url,
    mimeType: source.mimeType,
    byteSize: Math.max(0, source.byteSize),
    durationMs: source.durationMs,
    width: source.width,
    height: source.height
  }
}

function requiredMedia(source: ApiMediaSource, image = false): MediaSource {
  const value = media(source, image)
  if (!value?.url) throw new Error('内容媒体地址无效')
  return value
}

function mapTypedContent(content: ApiTypedContent): ArticleTypedContent {
  switch (content.kind) {
    case 'VIDEO':
      return {
        kind: 'VIDEO',
        episodes: [...content.episodes]
          .sort((left, right) => left.position - right.position)
          .map(episode => ({
            id: id(episode.id),
            title: episode.title,
            position: episode.position,
            preview: episode.preview,
            source: requiredMedia(episode.source),
            poster: media(episode.poster, true),
            subtitles: [...episode.subtitles]
              .sort((left, right) => left.position - right.position)
              .map(subtitle => ({
                id: id(subtitle.id),
                languageTag: subtitle.languageTag,
                label: subtitle.label ?? subtitle.languageTag,
                format: subtitle.format,
                defaultSubtitle: subtitle.defaultSubtitle,
                source: requiredMedia(subtitle.source)
              }))
          }))
      }
    case 'MUSIC':
      return {
        kind: 'MUSIC',
        albumTitle: content.albumTitle ?? '',
        albumArtist: content.albumArtist ?? '',
        releaseDate: content.releaseDate,
        tracks: [...content.tracks]
          .sort((left, right) => left.position - right.position)
          .map(track => ({
            id: id(track.id),
            title: track.title,
            artist: track.artist ?? content.albumArtist ?? '',
            discNumber: track.discNumber,
            trackNumber: track.trackNumber,
            position: track.position,
            source: requiredMedia(track.source),
            cover: media(track.cover, true),
            lyrics: track.lyrics.map(lyrics => ({
              id: id(lyrics.id),
              languageTag: lyrics.languageTag,
              format: lyrics.format,
              contentText: lyrics.contentText,
              source: media(lyrics.source),
              offsetMs: lyrics.offsetMs,
              defaultLyrics: lyrics.defaultLyrics
            }))
          }))
      }
    case 'LITERATURE':
      return { kind: 'LITERATURE', wordCount: content.wordCount, readingMinutes: content.readingMinutes }
    case 'GALLERY':
      return {
        kind: 'GALLERY',
        layoutStyle: content.layoutStyle,
        images: [...content.images].sort((left, right) => left.position - right.position).map(image => ({
          id: id(image.id), position: image.position, title: image.title ?? '', caption: image.caption ?? '', altText: image.altText ?? '',
          source: requiredMedia(image.source, true), thumbnail: media(image.thumbnail, true)
        }))
      }
    case 'GAME':
      return {
        kind: 'GAME', developer: content.developer ?? '', engine: content.engine ?? '', releaseDate: content.releaseDate,
        packages: [...content.packages].sort((left, right) => left.position - right.position).map(item => ({
          id: id(item.id), platform: item.platform, architecture: item.architecture, versionName: item.versionName ?? '', position: item.position, source: requiredMedia(item.source)
        }))
      }
  }
}

export function mapApiContentArticle(payload: ApiContentArticleDetail): ContentArticleDetail {
  if (payload.type !== payload.content.kind) throw new Error('文章类型与内容结构不一致')
  return {
    id: id(payload.id), authorId: id(payload.authorId), type: payload.type, status: payload.status, visibility: payload.visibility,
    slug: payload.slug, title: payload.title, summary: payload.summary ?? '', bodyHtml: payload.bodyHtml, rating: payload.rating,
    publishedAt: payload.publishedAt, updatedAt: payload.updatedAt, version: payload.version, tags: [...payload.tags],
    taxonomy: (payload.taxonomy ?? []).map(term => ({ ...term, termId: id(term.termId) })),
    cover: media(payload.cover, true),
    author: payload.author ? { id: id(payload.author.id), displayName: payload.author.displayName, avatarUrl: safeImageUrl(payload.author.avatarUrl) } : null,
    stats: { ...payload.stats }, content: mapTypedContent(payload.content)
  }
}

export async function fetchContentArticle(articleId: string, options: ContentArticleFetchOptions = {}): Promise<ContentArticleDetail> {
  const fetcher = options.fetcher ?? (globalThis as { $fetch?: ContentArticleFetchOptions['fetcher'] }).$fetch
  if (!fetcher) throw new Error('Nuxt $fetch is not available')
  const payload = await unwrap(fetcher<ApiContentArticleDetail>(`/api/content/articles/${encodeURIComponent(articleId)}`, {
    ...(options.baseURL ? { baseURL: options.baseURL } : {}),
    ...(options.signal ? { signal: options.signal } : {}),
    credentials: 'include'
  }), '内容详情加载失败')
  return mapApiContentArticle(payload)
}
