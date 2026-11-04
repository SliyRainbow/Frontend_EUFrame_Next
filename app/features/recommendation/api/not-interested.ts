import { buildOptions, getDefaultFetcher, unwrap, type Fetcher, type SpringPage } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import { mapContentFeedItem, type ApiFeedItem } from '../../content/api/content-feed'
import type {
  DismissedArticle,
  DismissedArticlePage,
  MutedAuthor,
  MutedTag,
  NotInterestedTarget
} from '../model/recommendation'

/**
 * 「不感兴趣」：不想再看的作品、作者、标签。整组接口要求登录，路径里没有用户 id——只能管自己的。
 * 只影响推荐（首页「推荐」与详情页「相关推荐」），不影响搜索、频道列表和关注动态。
 *
 *   PUT    /api/recommendations/feedback/{articles|authors|tags}/{id}   标记；重复标记只刷新时间
 *   DELETE /api/recommendations/feedback/{articles|authors|tags}/{id}   恢复；没标过的什么也不做
 *   DELETE /api/recommendations/feedback/articles                       -> { restored }  作品全部恢复
 *   GET    /api/recommendations/feedback/articles?page&size             -> Spring Page，按标记时间倒序
 *   GET    /api/recommendations/feedback/authors、…/tags                -> 列表，按标记时间倒序
 */
const BASE_PATH = '/api/recommendations/feedback'
const SEGMENTS: Record<NotInterestedTarget['kind'], string> = { article: 'articles', author: 'authors', tag: 'tags' }

interface ApiDismissedArticle {
  dismissedAt: string
  content: ApiFeedItem | null
}

interface ApiMutedAuthor {
  id: ApiId
  displayName: string | null
  avatarUrl: string | null
  mutedAt: string
}

interface ApiMutedTag {
  id: ApiId
  name: string
  mutedAt: string
}

export interface NotInterestedRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
}

function targetPath(target: NotInterestedTarget): string {
  return `${BASE_PATH}/${SEGMENTS[target.kind]}/${encodeURIComponent(normalizeId(target.id, `${target.kind} id`))}`
}

export async function markNotInterested(target: NotInterestedTarget, options: NotInterestedRequestOptions = {}): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<null>(targetPath(target), buildOptions({ apiBase: options.apiBase, method: 'PUT' })),
    'api.recommendation.markNotInterested'
  )
}

/** 撤销，也是「不想看的内容」里的「恢复」。 */
export async function undoNotInterested(target: NotInterestedTarget, options: NotInterestedRequestOptions = {}): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<null>(targetPath(target), buildOptions({ apiBase: options.apiBase, method: 'DELETE' })),
    'api.recommendation.undoNotInterested'
  )
}

/** @returns 恢复了几部 */
export async function restoreAllDismissedArticles(options: NotInterestedRequestOptions = {}): Promise<number> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<{ restored: number }>(`${BASE_PATH}/articles`, buildOptions({ apiBase: options.apiBase, method: 'DELETE' })),
    'api.recommendation.restoreAllDismissedArticles'
  )
  return Math.max(0, Number(result?.restored) || 0)
}

/** page 从 1 开始。他现在看不到的作品不在列表里，但仍计入总数（它们照样生效）。 */
export async function fetchDismissedArticles(
  request: { page?: number, size?: number } = {},
  options: NotInterestedRequestOptions = {}
): Promise<DismissedArticlePage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<SpringPage<ApiDismissedArticle>>(`${BASE_PATH}/articles`, buildOptions({
      apiBase: options.apiBase,
      query: { page: request.page, size: request.size }
    })),
    'api.recommendation.fetchDismissedArticles'
  )
  return {
    items: (page?.content ?? [])
      .filter((entry): entry is { dismissedAt: string, content: ApiFeedItem } => Boolean(entry?.content))
      .map((entry): DismissedArticle => ({ dismissedAt: entry.dismissedAt, content: mapContentFeedItem(entry.content) })),
    page: (page?.number ?? 0) + 1,
    totalPages: page?.totalPages ?? 0,
    totalElements: page?.totalElements ?? 0
  }
}

export async function fetchMutedAuthors(options: NotInterestedRequestOptions = {}): Promise<MutedAuthor[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const authors = await unwrap(
    () => fetcher<ApiMutedAuthor[]>(`${BASE_PATH}/authors`, buildOptions({ apiBase: options.apiBase })),
    'api.recommendation.fetchMutedAuthors'
  )
  return (authors ?? []).map(author => ({
    id: normalizeId(author.id, 'author id'),
    name: author.displayName?.trim() ?? '',
    avatarUrl: author.avatarUrl || null,
    mutedAt: author.mutedAt
  }))
}

export async function fetchMutedTags(options: NotInterestedRequestOptions = {}): Promise<MutedTag[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const tags = await unwrap(
    () => fetcher<ApiMutedTag[]>(`${BASE_PATH}/tags`, buildOptions({ apiBase: options.apiBase })),
    'api.recommendation.fetchMutedTags'
  )
  return (tags ?? []).map(tag => ({ id: normalizeId(tag.id, 'tag id'), name: tag.name, mutedAt: tag.mutedAt }))
}
