/**
 * 作品及修订稿的审核、下架和管理 API。
 *
 * 写操作携带审核时的版本，冲突由调用方刷新后重新确认。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher, type SpringPage } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import { mapApiContentArticle, type ApiContentArticleDetail } from './content-article'
import type { ArticleStatus, ContentArticleDetail } from '../model/content-article'
import type { DownloadPolicy } from '../model/content-download-settings'
import type { ContentType } from './content-taxonomy'
import type {
  AdminContentItem,
  ContentReviewDetail,
  ModerationReason,
  ReviewChapter,
  ReviewDecision,
  ReviewEvent,
  ReviewMediaItem,
  ReviewQueueItem
} from '../model/content-review'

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

/** 审核员修订：修正线上内容的展示字段、内容分级/可见性、子分类、下载权限、媒体引用，以及各品类专属规格与章节；note 为必填的内部说明 */
export interface ModeratorRevisionPayload {
  title: string
  summary?: string
  bodyHtml?: string
  coverAssetId?: string | null
  rating?: ContentArticleDetail['rating']
  visibility?: ContentArticleDetail['visibility']
  tags: string[]
  taxonomyTermIds?: string[]
  attachments: ModeratorAttachmentPayload[]
  mediaReplacements: ModeratorMediaReplacementPayload[]
  chapters?: ModeratorChapterRevisionPayload[]
  gameMetadata?: ModeratorGameMetadataPayload
  musicMetadata?: ModeratorMusicMetadataPayload
  galleryLayout?: 'MASONRY' | 'GRID' | 'SLIDESHOW'
  downloads?: ModeratorDownloadsPayload
  gameLinkPolicies?: ModeratorGameLinkPolicyPayload[]
  note: string
  version: number
}

export interface ModeratorAttachmentPayload {
  assetId: string
  role: 'ATTACHMENT' | 'SOURCE' | 'DOWNLOAD' | 'PROMOTION'
  caption?: string
}

export interface ModeratorMediaReplacementPayload {
  oldAssetId: string
  newAssetId: string
}

export interface ModeratorChapterRevisionPayload {
  chapterId: string
  title: string
  bodyHtml: string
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
  resources: Array<{ assetId: string; policy: DownloadPolicy }>
  ebookPolicy: DownloadPolicy
}

export interface ModeratorGameLinkPolicyPayload {
  linkId: string
  downloadPolicy: DownloadPolicy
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

const BASE_PATH = '/api/admin/content'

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
  const page = await unwrap(() => fetcher<SpringPage<ApiContentItem>>(`${BASE_PATH}/list`, buildOptions({
    apiBase: options.apiBase, signal: options.signal,
    query: { type: query.type, status: query.status, keyword: query.keyword, page: query.page, size: query.size }
  })), 'api.admin.fetchAdminContentList')
  return mapPage(page, item => ({
    ...item,
    id: normalizeId(item.id, 'content id'),
    authorId: normalizeId(item.authorId, 'author id'),
    revisionStatus: item.revisionStatus ?? null
  }))
}

export async function fetchReviewQueue(
  query: { page?: number, size?: number } = {}, options: ContentReviewApiOptions = {}
): Promise<SpringPage<ReviewQueueItem>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(() => fetcher<SpringPage<ApiQueueItem>>(`${BASE_PATH}/pending`, buildOptions({
    apiBase: options.apiBase, signal: options.signal, query: { page: query.page, size: query.size }
  })), 'api.admin.fetchReviewQueue')
  return mapPage(page, item => ({
    ...item, id: normalizeId(item.id, 'content id'), authorId: normalizeId(item.authorId, 'author id')
  }))
}

export async function fetchReviewDetail(id: string, options: ContentReviewApiOptions = {}): Promise<ContentReviewDetail> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const detail = await unwrap(() => fetcher<ApiReviewDetail>(contentPath(id, '/review-detail'), buildOptions({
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
  await post(id, '/take-down', input, options, 'api.admin.takeDownContent')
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
