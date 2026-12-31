/**
 * 作品及修订稿的审核、下架和管理 API。
 *
 * 写操作携带审核时的版本，冲突由调用方刷新后重新确认。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher, type SpringPage } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import { mapApiContentArticle, type ApiContentArticleDetail } from './article'
import type { ArticleStatus, ContentArticleDetail } from '../model/article'
import type { DownloadPolicy } from '../model/downloadSettings'
import type { GameArchitecture, GamePlatform } from '../model/game'
import type { LyricsFormat } from '../model/musicDraft'
import type { SubtitleFormat } from '../model/videoDraft'
import type { MediaAssetCatalogPage, MediaAssetKind, MediaAssetSummary } from '../../media/model/asset'
import type { ContentType } from './taxonomy'
import type {
  AdminContentItem,
  ContentReviewDetail,
  ModerationReason,
  ReviewChapter,
  ReviewDecision,
  ReviewEvent,
  ReviewMediaItem,
  ReviewQueueItem
} from '../model/review'

export interface ContentReviewApiOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

export interface AdminContentListQuery {
  /** 不传表示不限内容分区 */
  type?: ContentType
  /** 不传表示不限状态 */
  status?: ArticleStatus
  /** 标题模糊搜索；空串等于不筛选 */
  keyword?: string
  /** 1-indexed */
  page?: number
  size?: number
}

/** 驳回、下架、删除时 reasonCode 与 reason 必填；internal note 只有审核团队看得到 */
export interface ModerationInput extends Partial<ModerationReason> {
  note?: string
  version: number
}

/**
 * 审核员原位修订载荷：
 * - 基础字段（标题、简介、正文、封面、分级、可见性、标签、子分类）全品类共享；
 * - 五类结构化资源（视频分集+海报+多语字幕、音乐曲目+单曲封面+LRC歌词、图集图片、游戏发行版本/安装包/网盘与展示媒体、小说章节）按增量提交；
 * - 站内下载权限与额外独立附加下载文件统一收口至 `downloads`（`content.article_download` 单一真源）。
 */
export interface ModeratorRevisionPayload {
  title: string
  summary?: string
  bodyHtml?: string
  coverAssetId?: string | null
  rating?: ContentArticleDetail['rating']
  visibility?: ContentArticleDetail['visibility']
  tags: string[]
  taxonomyTermIds?: string[]
  chapters?: ModeratorChapterRevisionPayload[]
  removedChapterIds?: string[]
  removedChapterPositions?: number[]
  videoEpisodes?: ModeratorVideoEpisodePayload[]
  musicTracks?: ModeratorMusicTrackPayload[]
  galleryImages?: ModeratorGalleryImagePayload[]
  gameReleases?: ModeratorGameReleasePayload[]
  gameMedia?: ModeratorGameMediaPayload[]
  gameMetadata?: ModeratorGameMetadataPayload
  musicMetadata?: ModeratorMusicMetadataPayload
  galleryLayout?: 'MASONRY' | 'GRID' | 'SLIDESHOW'
  downloads?: ModeratorDownloadsPayload
  note: string
  version: number
}

export interface ModeratorChapterRevisionPayload {
  chapterId?: string | null
  position?: number
  title: string
  bodyHtml: string
}

export interface ModeratorVideoSubtitlePayload {
  subtitleId?: string | null
  assetId: string
  languageTag: string
  label: string
  format: SubtitleFormat
  defaultSubtitle: boolean
  position: number
}

export interface ModeratorVideoEpisodePayload {
  episodeId?: string | null
  title: string
  position: number
  videoAssetId: string
  posterAssetId?: string | null
  subtitles: ModeratorVideoSubtitlePayload[]
}

export interface ModeratorMusicLyricsPayload {
  lyricsId?: string | null
  languageTag: string
  format: LyricsFormat
  contentText?: string
  sourceAssetId?: string | null
  offsetMs: number
  defaultLyrics: boolean
}

export interface ModeratorMusicTrackPayload {
  trackId?: string | null
  title: string
  artist: string
  discNumber: number
  trackNumber: number
  position: number
  audioAssetId: string
  coverAssetId?: string | null
  lyrics: ModeratorMusicLyricsPayload[]
}

export interface ModeratorGalleryImagePayload {
  imageId?: string | null
  imageAssetId: string
  position: number
  title: string
  caption: string
  altText: string
}

export interface ModeratorGamePackagePayload {
  packageId?: string | null
  assetId: string
  label: string
  platform: GamePlatform
  architecture: GameArchitecture
  position: number
}

export interface ModeratorGameDownloadLinkPayload {
  linkId?: string | null
  label: string
  url: string
  extractionCode?: string
  platform: GamePlatform
  position: number
  downloadPolicy: DownloadPolicy
}

export interface ModeratorGameReleasePayload {
  releaseId?: string | null
  versionName: string
  releaseDate?: string | null
  notes: string
  position: number
  packages: ModeratorGamePackagePayload[]
  links: ModeratorGameDownloadLinkPayload[]
}

export interface ModeratorGameMediaPayload {
  assetId: string
  position: number
  label: string
}

export interface ModeratorGameMetadataPayload {
  developer?: string | null
  engine?: string | null
  releaseDate?: string | null
}

export interface ModeratorMusicMetadataPayload {
  albumTitle?: string | null
  albumArtist?: string | null
  releaseDate?: string | null
}

export interface ModeratorDownloadsPayload {
  resources: Array<{ assetId: string, policy: DownloadPolicy }>
  ebookPolicy: DownloadPolicy
}

export type ReviewMediaScope = 'AUTHOR' | 'SELF'

export interface ReviewMediaLibraryItem extends MediaAssetSummary {
  usedInArticle?: boolean
}

export interface ReviewMediaLibraryPage extends MediaAssetCatalogPage {
  items: ReviewMediaLibraryItem[]
}

export interface ReviewMediaLibraryQuery {
  scope?: ReviewMediaScope
  kinds?: readonly MediaAssetKind[]
  keyword?: string
  cursor?: string
  size?: number
}

type Wire<T, IdFields extends keyof T> = Omit<T, IdFields> & { [K in IdFields]: ApiId }

type ApiContentItem = Wire<AdminContentItem, 'id' | 'authorId'>
type ApiQueueItem = Wire<ReviewQueueItem, 'id' | 'authorId'>
type ApiReviewEvent = Wire<ReviewEvent, 'id' | 'reviewerId'>

export interface ApiReviewDetail extends Omit<ContentReviewDetail, 'id' | 'author' | 'current' | 'proposed' | 'media' | 'history'> {
  id: ApiId
  author: Wire<ContentReviewDetail['author'], 'id'>
  current: ApiContentArticleDetail
  proposed: ApiContentArticleDetail | null
  media: Array<Wire<ReviewMediaItem, 'id'>>
  history: ApiReviewEvent[]
}

const BASE_PATH = '/api/v1/admin/content'

function contentPath(id: string, suffix = ''): string {
  return `${BASE_PATH}/${encodeURIComponent(normalizeId(id, 'content id'))}${suffix}`
}

function mapPage<Api, T>(page: SpringPage<Api>, map: (item: Api) => T): SpringPage<T> {
  return { ...page, content: (page.content ?? []).map(map) }
}

export async function fetchAdminContentList(
  query: AdminContentListQuery = {}, options: ContentReviewApiOptions = {}
): Promise<SpringPage<AdminContentItem>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(() => fetcher<SpringPage<ApiContentItem>>(BASE_PATH, buildOptions({
    apiBase: options.apiBase, signal: options.signal,
    query: { type: query.type, status: query.status, keyword: query.keyword, page: query.page, size: query.size }
  })), 'api.admin.fetchAdminContentList')
  return mapPage(page, item => ({
    ...item,
    id: normalizeId(item.id, 'content id'),
    authorId: normalizeId(item.authorId, 'author id'),
    revisionStatus: item.revisionStatus ?? null,
    chapterCount: item.chapterCount ?? null,
    wordCount: item.wordCount ?? null
  }))
}

export interface AdminReviewQueueQuery {
  type?: ContentType
  subject?: 'SUBMISSION' | 'REVISION'
  page?: number
  size?: number
}

export async function fetchReviewQueue(
  query: AdminReviewQueueQuery = {}, options: ContentReviewApiOptions = {}
): Promise<SpringPage<ReviewQueueItem>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(() => fetcher<SpringPage<ApiQueueItem>>(`${BASE_PATH}/reviews`, buildOptions({
    apiBase: options.apiBase,
    signal: options.signal,
    query: {
      ...(query.type ? { type: query.type } : {}),
      ...(query.subject ? { subject: query.subject } : {}),
      page: query.page,
      size: query.size
    }
  })), 'api.admin.fetchReviewQueue')
  return mapPage(page, item => ({
    ...item,
    id: normalizeId(item.id, 'content id'),
    authorId: normalizeId(item.authorId, 'author id'),
    chapterCount: item.chapterCount ?? null,
    wordCount: item.wordCount ?? null
  }))
}

export async function fetchReviewDetail(id: string, options: ContentReviewApiOptions = {}): Promise<ContentReviewDetail> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const detail = await unwrap(() => fetcher<ApiReviewDetail>(contentPath(id, '/review'), buildOptions({
    apiBase: options.apiBase, signal: options.signal
  })), 'api.admin.fetchReviewDetail')
  return mapReviewDetail(detail)
}

/** 审核台的两个版本都按完整详情映射：修订稿里新加的子项没有 id、取不到的文件只剩 id，都照样展示 */
export function mapReviewDetail(detail: ApiReviewDetail): ContentReviewDetail {
  return {
    ...detail,
    id: normalizeId(detail.id, 'content id'),
    author: { ...detail.author, id: normalizeId(detail.author.id, 'author id') },
    current: mapApiContentArticle(detail.current, { complete: true }),
    proposed: detail.proposed ? mapApiContentArticle(detail.proposed, { complete: true }) : null,
    media: detail.media.map(item => ({ ...item, id: normalizeId(item.id, 'media id') })),
    history: detail.history.map(event => ({
      ...event, id: normalizeId(event.id, 'review id'), reviewerId: normalizeId(event.reviewerId, 'reviewer id')
    })),
    riskFlags: [...detail.riskFlags]
  }
}

export async function fetchReviewChapter(
  articleId: string, chapterId: string, options: ContentReviewApiOptions = {}
): Promise<ReviewChapter> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const chapter = await unwrap(() => fetcher<Wire<ReviewChapter, 'id'>>(
    contentPath(articleId, `/chapters/${encodeURIComponent(normalizeId(chapterId, 'chapter id'))}`),
    buildOptions({ apiBase: options.apiBase, signal: options.signal })
  ), 'api.admin.fetchReviewChapter')
  return { ...chapter, id: normalizeId(chapter.id, 'chapter id'), bodyHtml: chapter.bodyHtml ?? '' }
}

/**
 * 批量加载小说章节正文（单次最多请求 20 章），用于连续流式审阅与修订基准对照，避免逐章请求造成 N+1 往返。
 */
export async function fetchReviewChapters(
  articleId: string, chapterIds: string[], options: ContentReviewApiOptions = {}
): Promise<ReviewChapter[]> {
  const uniqueIds = [...new Set(chapterIds.map(id => normalizeId(id, 'chapter id')))]
  if (!uniqueIds.length) return []
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const batchIds = uniqueIds.slice(0, 20)
  const chapters = await unwrap(() => fetcher<Array<Wire<ReviewChapter, 'id'>>>(
    contentPath(articleId, '/chapters'),
    buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: { ids: batchIds.join(',') }
    })
  ), 'api.admin.fetchReviewChapters')
  return (chapters ?? []).map(chapter => ({
    ...chapter,
    id: normalizeId(chapter.id, 'chapter id'),
    bodyHtml: chapter.bodyHtml ?? ''
  }))
}

/**
 * 审核员修订指定稿件时的受控媒体库游标分页查询（`AUTHOR` 原作者作品级素材 | `SELF` 审核员本人素材）。
 */
export async function fetchReviewMediaLibrary(
  articleId: string,
  query: ReviewMediaLibraryQuery = {},
  options: ContentReviewApiOptions = {}
): Promise<ReviewMediaLibraryPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const trimmedKeyword = query.keyword?.trim()
  const normalizedKinds = query.kinds?.filter(Boolean)
  const page = await unwrap(() => fetcher<{ items: Array<Wire<ReviewMediaLibraryItem, 'id'>>, nextCursor?: string | null }>(
    contentPath(articleId, '/media'),
    buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: {
        scope: query.scope ?? 'AUTHOR',
        ...(normalizedKinds?.length ? { kind: normalizedKinds.join(',') } : {}),
        ...(trimmedKeyword ? { keyword: trimmedKeyword } : {}),
        cursor: query.cursor,
        size: query.size ?? 30
      }
    })
  ), 'api.admin.fetchReviewMediaLibrary')
  return {
    items: (page.items ?? []).map(item => ({
      ...item,
      id: normalizeId(item.id, 'media id')
    })),
    ...(page.nextCursor ? { nextCursor: page.nextCursor } : {})
  }
}

/** 审核送审的内容：是作品本身还是修订稿由后端按作品当前的状态判断 */
export async function reviewContent(
  id: string, decision: ReviewDecision, input: ModerationInput, options: ContentReviewApiOptions = {}
): Promise<void> {
  await post(id, '/review', { action: decision, ...input }, options, 'api.admin.reviewContent')
}

/** 下架退回：作品回到作者手里（驳回状态），读者看不到；修订稿留给作者接着改 */
export async function takeDownContent(
  id: string, input: ModerationInput, options: ContentReviewApiOptions = {}
): Promise<void> {
  await post(id, '/withdraw', input, options, 'api.admin.takeDownContent')
}

/** 删除作品（连同修订稿），没有恢复期 */
export async function deleteContentByModerator(
  id: string, input: ModerationInput, options: ContentReviewApiOptions = {}
): Promise<void> {
  await post(id, '/delete', input, options, 'api.admin.deleteContentByModerator')
}

/** 返回作品的新版本 */
export async function reviseContentByModerator(
  id: string, payload: ModeratorRevisionPayload, options: ContentReviewApiOptions = {}
): Promise<number> {
  return post<number>(id, '/revision', payload, options, 'api.admin.reviseContentByModerator')
}

async function post<T = string>(
  id: string, suffix: string, body: object, options: ContentReviewApiOptions, fallbackKey: string
): Promise<T> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(() => fetcher<T>(contentPath(id, suffix), buildOptions({
    apiBase: options.apiBase, signal: options.signal, method: 'POST', body
  })), fallbackKey)
}
