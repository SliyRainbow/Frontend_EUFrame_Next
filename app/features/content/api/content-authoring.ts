import { buildOptions, getDefaultFetcher, unwrap, type Fetcher, type SpringPage } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import type {
  ContentArticleWriteRequest,
  ContentDraft,
  ContentDraftStatus,
  ContentRating,
  ContentVisibility,
  LyricsFormat,
  SubtitleFormat
} from '../model/content-draft'

interface ApiMediaSource {
  id: ApiId
}

interface ApiEditableArticle {
  id: ApiId
  type: string
  status: ContentDraftStatus
  visibility: ContentVisibility
  title: string
  summary: string | null
  bodyHtml: string | null
  rating: ContentRating
  version: number
  tags: string[] | null
  taxonomy: Array<{ termId: ApiId }> | null
  cover: ApiMediaSource | null
  content: ApiVideoContent | ApiMusicContent | { kind: 'LITERATURE' | 'GALLERY' | 'GAME' }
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
    subtitles: Array<{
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
    id: ApiId
    title: string
    artist: string | null
    discNumber: number
    trackNumber: number
    position: number
    source: ApiMediaSource
    cover: ApiMediaSource | null
    lyrics: Array<{
      languageTag: string
      format: LyricsFormat
      contentText: string | null
      source: ApiMediaSource | null
      offsetMs: number
      defaultLyrics: boolean
    }>
  }>
}

interface ApiWriteResponse {
  articleId: ApiId
  version: number
  replayed?: boolean
}

interface ApiAuthorArticle {
  id: ApiId
  authorId: ApiId
  title: string
  summary: string | null
  coverUrl: string | null
  type: 'VIDEO' | 'MUSIC' | 'LITERATURE' | 'GALLERY' | 'GAME'
  status: ContentDraftStatus
  rating: ContentRating
  tags: string[]
  viewCount: number
  likeCount: number
  createdAt: string
  updatedAt: string
}

export interface ContentWriteResponse {
  articleId: string
  version: number
  replayed: boolean
}

export interface AuthorArticleListItem extends Omit<ApiAuthorArticle, 'id' | 'authorId'> {
  id: string
  authorId: string
}

export interface ContentAuthoringOptions {
  apiBase?: string
  fetcher?: Fetcher
}

export interface AuthorArticleListRequest {
  page?: number
  size?: number
  type?: 'VIDEO' | 'MUSIC'
}

function mapWriteResponse(response: ApiWriteResponse): ContentWriteResponse {
  return {
    articleId: normalizeId(response.articleId, 'article id'),
    version: response.version,
    replayed: response.replayed ?? false
  }
}

export function mapEditableArticle(payload: ApiEditableArticle): ContentDraft {
  const base = {
    id: normalizeId(payload.id, 'article id'),
    version: payload.version,
    status: payload.status,
    visibility: payload.visibility,
    rating: payload.rating,
    title: payload.title,
    summary: payload.summary ?? '',
    bodyHtml: payload.bodyHtml ?? '',
    coverAssetId: payload.cover ? normalizeId(payload.cover.id, 'cover asset id') : '',
    tags: [...(payload.tags ?? [])],
    taxonomyTermIds: (payload.taxonomy ?? []).map(term => normalizeId(term.termId, 'taxonomy term id'))
  }

  if (payload.type === 'VIDEO' && payload.content.kind === 'VIDEO') {
    return {
      ...base,
      type: 'VIDEO',
      video: {
        episodes: [...payload.content.episodes]
          .sort((left, right) => left.position - right.position)
          .map(episode => ({
            episodeId: normalizeId(episode.id, 'episode id'),
            title: episode.title,
            videoAssetId: normalizeId(episode.source.id, 'video asset id'),
            posterAssetId: episode.poster ? normalizeId(episode.poster.id, 'poster asset id') : '',
            preview: episode.preview,
            subtitles: [...episode.subtitles]
              .sort((left, right) => left.position - right.position)
              .map(subtitle => ({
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
        tracks: [...payload.content.tracks]
          .sort((left, right) => left.position - right.position)
          .map(track => ({
            trackId: normalizeId(track.id, 'track id'),
            title: track.title,
            artist: track.artist ?? '',
            discNumber: track.discNumber,
            trackNumber: track.trackNumber,
            audioAssetId: normalizeId(track.source.id, 'audio asset id'),
            coverAssetId: track.cover ? normalizeId(track.cover.id, 'track cover asset id') : '',
            lyrics: track.lyrics.map(lyrics => ({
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

  throw new Error('Editable article type and content do not match VIDEO or MUSIC')
}

export async function createContentArticle(
  request: ContentArticleWriteRequest,
  idempotencyKey: string,
  options: ContentAuthoringOptions = {}
): Promise<ContentWriteResponse> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const response = await unwrap(fetcher<ApiWriteResponse>('/api/content/articles', buildOptions({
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
  const response = await unwrap(fetcher<ApiWriteResponse>(
    `/api/content/articles/${encodeURIComponent(normalizeId(articleId, 'article id'))}`,
    buildOptions({
      apiBase: options.apiBase,
      method: 'PUT',
      body: { ...request, expectedVersion }
    })
  ), 'Content update failed')
  return mapWriteResponse(response)
}

export async function fetchEditableContentArticle(
  articleId: string,
  options: ContentAuthoringOptions = {}
): Promise<ContentDraft> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const response = await unwrap(fetcher<ApiEditableArticle>(
    `/api/content/articles/${encodeURIComponent(normalizeId(articleId, 'article id'))}/edit`,
    buildOptions({ apiBase: options.apiBase })
  ), 'Editable content could not be loaded')
  return mapEditableArticle(response)
}

export async function fetchMyContentArticles(
  request: AuthorArticleListRequest = {},
  options: ContentAuthoringOptions = {}
): Promise<SpringPage<AuthorArticleListItem>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const response = await unwrap(fetcher<SpringPage<ApiAuthorArticle>>(
    '/api/content/authors/me/articles',
    buildOptions({
      apiBase: options.apiBase,
      query: { page: request.page ?? 1, size: request.size ?? 20, type: request.type }
    })
  ), 'Your content could not be loaded')
  return mapAuthorArticlePage(response)
}

function mapAuthorArticlePage(
  response: SpringPage<ApiAuthorArticle>
): SpringPage<AuthorArticleListItem> {
  return {
    ...response,
    content: (response.content ?? []).map(item => ({
      ...item,
      id: normalizeId(item.id, 'article id'),
      authorId: normalizeId(item.authorId, 'author id')
    }))
  }
}

export async function fetchAuthorArticles(
  authorId: string,
  request: AuthorArticleListRequest = {},
  options: ContentAuthoringOptions = {}
): Promise<SpringPage<AuthorArticleListItem>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const response = await unwrap(fetcher<SpringPage<ApiAuthorArticle>>(
    `/api/content/authors/${encodeURIComponent(normalizeId(authorId, 'author id'))}/articles`,
    buildOptions({
      apiBase: options.apiBase,
      query: { page: request.page ?? 1, size: request.size ?? 20, type: request.type }
    })
  ), 'Author content could not be loaded')
  return mapAuthorArticlePage(response)
}
