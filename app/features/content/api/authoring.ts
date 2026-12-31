import type { DownloadPolicy, ContentDownloadsView } from '../model/downloadSettings'
/**
 * 作者写作品：创建、编辑、放弃修订稿、删除，以及编辑器按章加载小说正文。
 *
 * 后端契约（euframe-content）：
 *   POST   /api/v1/content/articles  (Idempotency-Key)          创建作品
 *   GET    /api/v1/content/articles/{id}/edit                    编辑器载入：{ article, rejectionReason, revision }
 *   PUT    /api/v1/content/articles/{id}                         保存或提交；已发布的作品落在修订稿上
 *   DELETE /api/v1/content/articles/{id}/revision?expectedVersion 放弃修订稿，返回作品新版本
 *   DELETE /api/v1/content/articles/{id}?expectedVersion          删除作品
 *   GET    /api/v1/content/articles/{id}/chapters/{chapterId}/edit 按章加载正文（作品当前的这一版）
 */
import { requestNoContent, buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import {
  GALLERY_LAYOUTS,
  gameDraftKey,
  type ContentArticleWriteRequest,
  type ContentDraft,
  type ContentDraftStatus,
  type ContentRating,
  type ContentReviewState,
  type ContentRevisionStatus,
  type ContentVisibility,
  type GalleryLayout,
  type GameContent,
  type GameDownloadLinkDraft,
  type GamePackageDraft,
  type GameReleaseDraft,
  type GameShowcaseMediaDraft,
  type LiteratureChapterDraft,
  type LyricsFormat,
  type SubtitleFormat
} from '../model/draft'
import { literatureChapterKey } from '../model/literatureDraft'
import { isGameArchitecture, isGamePlatform } from '../model/game'

interface ApiMediaSource {
  id: ApiId
  mimeType?: string | null
}

/** 修订稿里新加的子项还没有 id（落到作品上才有） */
type ApiChildId = ApiId | null

interface ApiEditableArticle {
  id: ApiId
  type: string
  status: ContentDraftStatus
  visibility: ContentVisibility
  title: string
  summary: string | null
  bodyHtml: string | null
  downloads?: ContentDownloadsView | null
  rating: ContentRating
  version: number
  tags: string[] | null
  taxonomy: Array<{ termId: ApiId }> | null
  cover: ApiMediaSource | null
  content: ApiVideoContent | ApiMusicContent | ApiGalleryContent | ApiGameContent | ApiLiteratureContent
}

interface ApiEditableEnvelope {
  article: ApiEditableArticle
  rejectionReason: string | null
  revision: {
    status: ContentRevisionStatus
    rejectionReason: string | null
    submittedAt: string | null
    updatedAt: string
  } | null
}

interface ApiVideoContent {
  kind: 'VIDEO'
  episodes: Array<{
    id: ApiChildId
    title: string
    position: number
    source: ApiMediaSource
    poster: ApiMediaSource | null
    subtitles: Array<{
      id: ApiChildId
      languageTag: string
      label: string | null
      format: SubtitleFormat
      defaultSubtitle: boolean
      position: number
      source: ApiMediaSource
    }>
  }>
}

interface ApiMusicContent {
  kind: 'MUSIC'
  albumTitle: string | null
  albumArtist: string | null
  releaseDate: string | null
  tracks: Array<{
    id: ApiChildId
    title: string
    artist: string | null
    discNumber: number
    trackNumber: number
    position: number
    source: ApiMediaSource
    cover: ApiMediaSource | null
    lyrics: Array<{
      id: ApiChildId
      languageTag: string
      format: LyricsFormat
      contentText: string | null
      source: ApiMediaSource | null
      offsetMs: number
      defaultLyrics: boolean
    }>
  }>
}

interface ApiGalleryContent {
  kind: 'GALLERY'
  layoutStyle: string
  images: Array<{
    id: ApiChildId
    position: number
    title: string | null
    caption: string | null
    altText: string | null
    source: ApiMediaSource
  }>
}

interface ApiGameContent {
  kind: 'GAME'
  developer: string | null
  engine: string | null
  releaseDate: string | null
  media?: Array<{ position: number, label: string | null, source: ApiMediaSource }> | null
  releases: Array<{
    id: ApiChildId
    versionName: string | null
    releaseDate: string | null
    notes: string | null
    position: number
    packages: Array<{ id: ApiChildId, label: string | null, platform: string, architecture: string, position: number, source: ApiMediaSource }>
    links: Array<{ id: ApiChildId, label: string, platform: string, position: number, url: string | null, extractionCode: string | null, downloadPolicy?: DownloadPolicy }>
  }>
}

/** 目录；修订稿里改过（或新加）的章节带着那一版正文，其余章节的正文按章加载 */
interface ApiLiteratureContent {
  kind: 'LITERATURE'
  chapters: Array<{
    id: ApiChildId
    title: string
    position: number
    wordCount: number
    publishedAt: string | null
    bodyHtml?: string | null
  }>
}

interface ApiChapterBody {
  id: ApiId
  title: string
  bodyHtml: string
  wordCount: number
}

interface ApiWriteResponse {
  articleId: ApiId
  version: number
  replayed?: boolean
}

export interface ContentWriteResponse {
  articleId: string
  version: number
  replayed: boolean
}

export interface ContentAuthoringOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

function mapWriteResponse(response: ApiWriteResponse): ContentWriteResponse {
  return {
    articleId: normalizeId(response.articleId, 'article id'),
    version: response.version,
    replayed: response.replayed ?? false
  }
}

function childId(value: ApiChildId, field: string): string | undefined {
  return value === null || value === undefined ? undefined : normalizeId(value, field)
}

function mapReview(envelope: ApiEditableEnvelope): ContentReviewState {
  return {
    rejectionReason: envelope.rejectionReason ?? null,
    revision: envelope.revision ? { ...envelope.revision, rejectionReason: envelope.revision.rejectionReason ?? null } : null
  }
}

/**
 * 编辑器从哪一份开始改由服务端决定：作品有修订稿时 article 就是修订稿里的那一版，状态、版本仍是作品本身的。
 */
export function mapEditableArticle(envelope: ApiEditableEnvelope): ContentDraft {
  const payload = envelope.article
  const base = {
    id: normalizeId(payload.id, 'article id'),
    version: payload.version,
    status: payload.status,
    visibility: payload.visibility,
    rating: payload.rating,
    title: payload.title,
    summary: payload.summary ?? '',
    bodyHtml: payload.bodyHtml ?? '',
    downloads: payload.downloads
      ? { resources: payload.downloads.resources.map(({ assetId, policy, filename }) =>
          ({ assetId: String(assetId), policy, filename })), ebookPolicy: payload.downloads.ebookPolicy }
      : undefined,
    coverAssetId: payload.cover ? normalizeId(payload.cover.id, 'cover asset id') : '',
    tags: [...(payload.tags ?? [])],
    taxonomyTermIds: (payload.taxonomy ?? []).map(term => normalizeId(term.termId, 'taxonomy term id')),
    review: mapReview(envelope)
  }

  if (payload.type === 'VIDEO' && payload.content.kind === 'VIDEO') {
    return {
      ...base,
      type: 'VIDEO',
      video: {
        episodes: byPosition(payload.content.episodes).map(episode => ({
          episodeId: childId(episode.id, 'episode id'),
          title: episode.title,
          videoAssetId: normalizeId(episode.source.id, 'video asset id'),
          posterAssetId: episode.poster ? normalizeId(episode.poster.id, 'poster asset id') : '',
          subtitles: byPosition(episode.subtitles).map(subtitle => ({
            subtitleId: childId(subtitle.id, 'subtitle id'),
            assetId: normalizeId(subtitle.source.id, 'subtitle asset id'),
            languageTag: subtitle.languageTag,
            label: subtitle.label ?? '',
            format: subtitle.format,
            defaultSubtitle: subtitle.defaultSubtitle
          }))
        }))
      }
    }
  }

  if (payload.type === 'MUSIC' && payload.content.kind === 'MUSIC') {
    return {
      ...base,
      type: 'MUSIC',
      music: {
        albumTitle: payload.content.albumTitle ?? '',
        albumArtist: payload.content.albumArtist ?? '',
        releaseDate: payload.content.releaseDate ?? '',
        tracks: byPosition(payload.content.tracks).map(track => ({
          trackId: childId(track.id, 'track id'),
          title: track.title,
          artist: track.artist ?? '',
          discNumber: track.discNumber,
          trackNumber: track.trackNumber,
          audioAssetId: normalizeId(track.source.id, 'audio asset id'),
          coverAssetId: track.cover ? normalizeId(track.cover.id, 'track cover asset id') : '',
          lyrics: track.lyrics.map(lyrics => ({
            lyricsId: childId(lyrics.id, 'lyrics id'),
            languageTag: lyrics.languageTag,
            format: lyrics.format,
            contentText: lyrics.contentText ?? '',
            sourceAssetId: lyrics.source ? normalizeId(lyrics.source.id, 'lyrics asset id') : '',
            offsetMs: lyrics.offsetMs,
            defaultLyrics: lyrics.defaultLyrics
          }))
        }))
      }
    }
  }

  if (payload.type === 'GALLERY' && payload.content.kind === 'GALLERY') {
    return {
      ...base,
      type: 'GALLERY',
      gallery: {
        layout: galleryLayout(payload.content.layoutStyle),
        images: byPosition(payload.content.images).map(image => ({
          imageId: childId(image.id, 'gallery image id'),
          assetId: normalizeId(image.source.id, 'gallery image asset id'),
          title: image.title ?? '',
          caption: image.caption ?? '',
          altText: image.altText ?? ''
        }))
      }
    }
  }

  if (payload.type === 'GAME' && payload.content.kind === 'GAME') {
    return { ...base, type: 'GAME', game: mapEditableGame(payload.content) }
  }

  if (payload.type === 'LITERATURE' && payload.content.kind === 'LITERATURE') {
    return {
      ...base,
      type: 'LITERATURE',
      literature: { chapters: byPosition(payload.content.chapters).map(mapEditableChapter) }
    }
  }

  throw new Error(`Editable article type ${payload.type} is not supported by the editor`)
}

type ApiLiteratureChapter = ApiLiteratureContent['chapters'][number]

/** 带着正文来的章节（修订稿里改过的）正文就算已加载：原样即那一版 */
function mapEditableChapter(chapter: ApiLiteratureChapter): LiteratureChapterDraft {
  const chapterId = childId(chapter.id, 'chapter id') ?? ''
  const bodyHtml = chapter.bodyHtml ?? null
  return {
    key: literatureChapterKey(chapterId || undefined),
    chapterId,
    title: chapter.title,
    bodyHtml,
    savedBodyHtml: bodyHtml,
    wordCount: chapter.wordCount,
    publishedAt: chapter.publishedAt ?? null
  }
}

type ApiGameRelease = ApiGameContent['releases'][number]

function byPosition<T extends { position: number }>(items: T[]): T[] {
  return [...items].sort((left, right) => left.position - right.position)
}

function mapEditableGame(content: ApiGameContent): GameContent {
  return {
    developer: content.developer ?? '',
    engine: content.engine ?? '',
    releaseDate: content.releaseDate ?? '',
    media: byPosition(content.media ?? []).map((item): GameShowcaseMediaDraft => {
      const assetId = normalizeId(item.source.id, 'game showcase media asset id')
      const kind = item.source.mimeType?.toLowerCase().startsWith('video/') ? 'VIDEO' : 'IMAGE'
      return {
        key: gameDraftKey('media', assetId),
        assetId,
        kind,
        label: item.label ?? ''
      }
    }),
    releases: byPosition(content.releases).map(mapEditableGameRelease)
  }
}

function mapEditableGameRelease(release: ApiGameRelease): GameReleaseDraft {
  const releaseId = childId(release.id, 'game release id')
  return {
    key: gameDraftKey('release', releaseId),
    releaseId,
    versionName: release.versionName ?? '',
    releaseDate: release.releaseDate ?? '',
    notes: release.notes ?? '',
    packages: byPosition(release.packages).map((item): GamePackageDraft => {
      const packageId = childId(item.id, 'game package id')
      return {
        key: gameDraftKey('package', packageId),
        packageId,
        assetId: normalizeId(item.source.id, 'game package asset id'),
        label: item.label ?? '',
        platform: isGamePlatform(item.platform) ? item.platform : 'OTHER',
        architecture: isGameArchitecture(item.architecture) ? item.architecture : 'ANY'
      }
    }),
    // 作者编辑自己的作品时接口会带回完整地址与提取码（公开详情里没有）
    links: byPosition(release.links).map((link): GameDownloadLinkDraft => {
      const linkId = childId(link.id, 'game download link id')
      return {
        key: gameDraftKey('link', linkId),
        linkId,
        label: link.label,
        url: link.url ?? '',
        extractionCode: link.extractionCode ?? '',
        downloadPolicy: link.downloadPolicy ?? 'ALLOW',
        platform: isGamePlatform(link.platform) ? link.platform : 'OTHER'
      }
    })
  }
}

/** 老数据的布局值按库约束只会是这三种；万一出现别的值按瀑布流打开，保存时写回合法值。 */
function galleryLayout(value: string): GalleryLayout {
  return (GALLERY_LAYOUTS as readonly string[]).includes(value) ? value as GalleryLayout : 'MASONRY'
}

function articlePath(articleId: string, suffix = ''): string {
  return `/api/v1/content/articles/${encodeURIComponent(normalizeId(articleId, 'article id'))}${suffix}`
}

export async function createContentArticle(
  request: ContentArticleWriteRequest,
  idempotencyKey: string,
  options: ContentAuthoringOptions = {}
): Promise<ContentWriteResponse> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const response = await unwrap(() => fetcher<ApiWriteResponse>('/api/v1/content/articles', buildOptions({
    apiBase: options.apiBase,
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: request
  })), 'Content creation failed')
  return mapWriteResponse(response)
}

export async function updateContentArticle(
  articleId: string,
  request: ContentArticleWriteRequest,
  expectedVersion: number,
  options: ContentAuthoringOptions = {}
): Promise<ContentWriteResponse> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const response = await unwrap(() => fetcher<ApiWriteResponse>(articlePath(articleId), buildOptions({
    apiBase: options.apiBase,
    method: 'PUT',
    body: { ...request, expectedVersion }
  })), 'Content update failed')
  return mapWriteResponse(response)
}

export async function fetchEditableContentArticle(
  articleId: string,
  options: ContentAuthoringOptions = {}
): Promise<ContentDraft> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const response = await unwrap(() => fetcher<ApiEditableEnvelope>(articlePath(articleId, '/edit'), buildOptions({
    apiBase: options.apiBase, signal: options.signal
  })), 'Editable content could not be loaded')
  return mapEditableArticle(response)
}

/** 放弃修订稿，编辑器回到线上版本；返回作品的新版本 */
export async function discardContentRevision(
  articleId: string,
  expectedVersion: number,
  options: ContentAuthoringOptions = {}
): Promise<number> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(() => fetcher<number>(articlePath(articleId, '/revision'), buildOptions({
    apiBase: options.apiBase, method: 'DELETE', query: { expectedVersion }
  })), 'api.content.discardContentRevision')
}

export async function deleteContentArticle(
  articleId: string,
  expectedVersion: number,
  options: ContentAuthoringOptions = {}
): Promise<void> {
  await requestNoContent(
    articlePath(articleId),
    { ...options, method: 'DELETE', query: { expectedVersion } },
    'api.content.deleteContentArticle'
  )
}

/** 作品当前这一版里的某一章正文（修订稿里改过的章节随编辑器载入一起下发，不走这里） */
export async function fetchEditableChapterBody(
  articleId: string,
  chapterId: string,
  options: ContentAuthoringOptions = {}
): Promise<string> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const response = await unwrap(() => fetcher<ApiChapterBody>(
    articlePath(articleId, `/chapters/${encodeURIComponent(normalizeId(chapterId, 'chapter id'))}/edit`),
    buildOptions({ apiBase: options.apiBase, signal: options.signal })
  ), 'api.content.fetchEditableChapterBody')
  return response.bodyHtml ?? ''
}
