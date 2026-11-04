/**
 * 后台内容审核与管理。编辑与管理员可用。
 *
 * 后端契约（euframe-admin AdminContentController）：
 *   GET  /api/admin/content/list?status&keyword&page&size  内容列表（带修订稿状态）
 *   GET  /api/admin/content/pending?page&size               待审队列：新投稿与修订稿排在一起，先提交的在前
 *   GET  /api/admin/content/{id}/review-detail              审核台上的一篇稿件
 *   GET  /api/admin/content/{id}/chapters/{chapterId}       按章加载小说正文（作品当前的这一版）
 *   POST /api/admin/content/{id}/review     { action, reasonCode, reason, note, version }  审核送审的作品或修订稿
 *   POST /api/admin/content/{id}/take-down  { reasonCode, reason, note, version }          下架退回
 *   POST /api/admin/content/{id}/delete     { reasonCode, reason, note, version }          删除
 *   POST /api/admin/content/{id}/revision   审核员修订线上内容，返回新版本
 *
 * 每个动作都带着审核员看到的版本：作者在审核期间又保存过、或别的审核员先处理了，后端报冲突。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher, type SpringPage } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import { mapApiContentArticle, type ApiContentArticleDetail } from './content-article'
import type { ArticleStatus } from '../model/content-article'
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

/** 审核员修订：改线上内容的展示部分，替换或补充媒体；note 为必填的内部说明 */
export interface ModeratorRevisionPayload {
  title: string
  summary?: string
  bodyHtml?: string
  coverAssetId?: string | null
  tags: string[]
  attachments: ModeratorAttachmentPayload[]
  mediaReplacements: ModeratorMediaReplacementPayload[]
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
    query: { status: query.status, keyword: query.keyword, page: query.page, size: query.size }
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
