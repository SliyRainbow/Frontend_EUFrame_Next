import type { DownloadPolicy, ContentDownloadsView } from '../model/content-download-settings'
import { safeImageUrl, safeMediaUrl } from '../../../utils/safe-url'
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import type { ArticleTypedContent, ContentArticleDetail, ContentArticleType, GamePackage, MediaSource } from '../model/content-article'
import { isGameArchitecture, isGamePlatform, type GameArchitecture, type GamePlatform } from '../model/game'

type ApiId = string | number

/** 媒体引用。完整详情（作者编辑、审核员审稿）里取不到的文件只剩 id：地址与类型为 null */
export interface ApiMediaSource {
  id: ApiId
  url: string | null
  mimeType: string | null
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
  | { kind: 'LITERATURE'; wordCount: number; readingMinutes: number; chapters?: Array<{ id: ApiId | null; title: string; position: number; wordCount: number; publishedAt: string | null; bodyHtml?: string | null }> }
  | { kind: 'GALLERY'; layoutStyle: 'MASONRY' | 'GRID' | 'SLIDESHOW'; images: Array<{ id: ApiId; position: number; title: string | null; caption: string | null; altText: string | null; source: ApiMediaSource; thumbnail: ApiMediaSource | null }> }
  | ApiGameContent

interface ApiGameContent {
  kind: 'GAME'
  developer: string | null
  engine: string | null
  releaseDate: string | null
  media?: Array<{ position: number; label: string | null; source: ApiMediaSource }>
  releases: Array<{
    id: ApiId
    versionName: string | null
    releaseDate: string | null
    notes: string | null
    position: number
    packages: Array<{ id: ApiId; label: string | null; fileName: string | null; platform: string; architecture: string; position: number; source: ApiMediaSource }>
    links: Array<{ id: ApiId; label: string; platform: string; host: string | null; position: number; url: string | null; extractionCode: string | null, downloadPolicy?: DownloadPolicy }>
  }>
}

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
  downloads?: ContentDownloadsView | null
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
  fetcher?: Fetcher
}

/**
 * 作者与审核员看的完整详情（编辑器、审核台）与读者详情同一结构，但要宽容两种情况：
 * 修订稿里新加的子项还没有 id（映射为空串），引用的文件取不到时只剩 id（地址为空串），由界面提示。
 * 读者详情不开这个选项：主媒体缺失说明数据坏了，照旧报错。
 */
export interface ContentArticleMappingOptions {
  complete?: boolean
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
    mimeType: source.mimeType ?? '',
    byteSize: Math.max(0, source.byteSize),
    durationMs: source.durationMs,
    width: source.width,
    height: source.height
  }
}

function mapTypedContent(content: ApiTypedContent, complete: boolean): ArticleTypedContent {
  /** 子项 id：完整详情里修订稿新加的子项还没有 id */
  const childId = (value: ApiId | null): string => value == null && complete ? '' : id(value as ApiId)
  const requiredMedia = (source: ApiMediaSource, image = false): MediaSource => {
    const value = media(source, image)
    if (value && (value.url || complete)) return value
    throw new Error('内容媒体地址无效')
  }
  switch (content.kind) {
    case 'VIDEO':
      return {
        kind: 'VIDEO',
        episodes: [...content.episodes]
          .sort((left, right) => left.position - right.position)
          .map(episode => ({
            id: childId(episode.id),
            title: episode.title,
            position: episode.position,
            source: requiredMedia(episode.source),
            poster: media(episode.poster, true),
            subtitles: [...episode.subtitles]
              .sort((left, right) => left.position - right.position)
              .map(subtitle => ({
                id: childId(subtitle.id),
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
            id: childId(track.id),
            title: track.title,
            artist: track.artist ?? content.albumArtist ?? '',
            discNumber: track.discNumber,
            trackNumber: track.trackNumber,
            position: track.position,
            source: requiredMedia(track.source),
            cover: media(track.cover, true),
            lyrics: track.lyrics.map(lyrics => ({
              id: childId(lyrics.id),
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
      return {
        kind: 'LITERATURE',
        wordCount: content.wordCount,
        readingMinutes: content.readingMinutes,
        chapters: byPosition(content.chapters ?? []).map(chapter => ({
          id: childId(chapter.id), title: chapter.title, position: chapter.position, wordCount: chapter.wordCount, publishedAt: chapter.publishedAt ?? null,
          ...(chapter.bodyHtml == null ? {} : { bodyHtml: chapter.bodyHtml })
        }))
      }
    case 'GALLERY':
      return {
        kind: 'GALLERY',
        layoutStyle: content.layoutStyle,
        images: [...content.images].sort((left, right) => left.position - right.position).map(image => ({
          id: childId(image.id), position: image.position, title: image.title ?? '', caption: image.caption ?? '', altText: image.altText ?? '',
          source: requiredMedia(image.source, true), thumbnail: media(image.thumbnail, true)
        }))
      }
    case 'GAME':
      return mapGameContent(content, childId, complete)
  }
}

function byPosition<T extends { position: number }>(items: readonly T[]): T[] {
  return [...items].sort((left, right) => left.position - right.position)
}

function gamePlatform(value: string): GamePlatform {
  return isGamePlatform(value) ? value : 'OTHER'
}

function gameArchitecture(value: string): GameArchitecture {
  return isGameArchitecture(value) ? value : 'ANY'
}

/**
 * 单个资源文件地址不合规时读者详情只跳过它：下载区少一个文件，好过整页详情打不开。
 * 完整详情照样留着它（地址为空串），作者与审核员看得到是哪一个出了问题。
 */
function mapGameContent(
  content: ApiGameContent, childId: (value: ApiId | null) => string, complete: boolean
): Extract<ArticleTypedContent, { kind: 'GAME' }> {
  return {
    kind: 'GAME', developer: content.developer ?? '', engine: content.engine ?? '', releaseDate: content.releaseDate,
    media: byPosition(content.media ?? []).flatMap(item => {
      const source = media(item.source)
      return source && (source.url || complete) && /^(image|video)\//.test(source.mimeType)
        ? [{ position: item.position, label: item.label ?? '', source }]
        : []
    }),
    releases: byPosition(content.releases).map(release => ({
      id: childId(release.id), versionName: release.versionName ?? '', releaseDate: release.releaseDate,
      notes: release.notes ?? '', position: release.position,
      packages: byPosition(release.packages).flatMap((item): GamePackage[] => {
        const source = media(item.source)
        return source && (source.url || complete)
          ? [{ id: childId(item.id), label: item.label ?? '', fileName: item.fileName ?? '', platform: gamePlatform(item.platform), architecture: gameArchitecture(item.architecture), position: item.position, source }]
          : []
      }),
      links: byPosition(release.links).map(link => ({
        id: childId(link.id), label: link.label, platform: gamePlatform(link.platform), host: link.host ?? '',
        position: link.position, url: link.url, extractionCode: link.extractionCode, downloadPolicy: link.downloadPolicy
      }))
    }))
  }
}

export function mapApiContentArticle(
  payload: ApiContentArticleDetail, options: ContentArticleMappingOptions = {}
): ContentArticleDetail {
  if (payload.type !== payload.content.kind) throw new Error('文章类型与内容结构不一致')
  return {
    id: id(payload.id), authorId: id(payload.authorId), type: payload.type, status: payload.status, visibility: payload.visibility,
    slug: payload.slug, title: payload.title, summary: payload.summary ?? '', bodyHtml: payload.bodyHtml, rating: payload.rating,
    publishedAt: payload.publishedAt, updatedAt: payload.updatedAt, version: payload.version, tags: [...payload.tags],
    taxonomy: (payload.taxonomy ?? []).map(term => ({ ...term, termId: id(term.termId) })),
    downloads: payload.downloads,
    cover: media(payload.cover, true),
    author: payload.author ? { id: id(payload.author.id), displayName: payload.author.displayName, avatarUrl: safeImageUrl(payload.author.avatarUrl) } : null,
    stats: { ...payload.stats }, content: mapTypedContent(payload.content, options.complete === true)
  }
}

export async function fetchContentArticle(articleId: string, options: ContentArticleFetchOptions = {}): Promise<ContentArticleDetail> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const payload = await unwrap(() => fetcher<ApiContentArticleDetail>(
    `/api/v1/content/articles/${encodeURIComponent(articleId)}`,
    buildOptions({ apiBase: options.baseURL, signal: options.signal })
  ), 'api.content.fetchContentArticle', { silent: true })
  return mapApiContentArticle(payload)
}
