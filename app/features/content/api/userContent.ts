/**
 * 作者作品、作品收藏和作品评论的 API。
 *
 * 作品范围包含五类内容，论坛帖子使用独立 API；收藏可见性由后端按当前查看者权限决定。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher, type SpringPage } from '../../../services/http'
import { safeImageUrl } from '../../../utils/safeUrl'
import { mapContentSummaryToFeedItem, type ContentSummary } from '../model/summary'
import type { ContentFeedItem } from '../model/feed'
import { normalizeId, type ApiId } from '../../../utils/id'

export type UserContentItem = ContentFeedItem

export interface UserCommentVO {
  id: string
  content: string
  createTime: string
  articleId: string
  articleTitle: string
  articleType: string
  articleCover?: string | null
  articleSummary?: string | null
  articleAuthorName?: string | null
  likeCount?: number
  replyToUser?: string | null
  replyExcerpt?: string | null
}

type UserCommentApiDTO = Omit<UserCommentVO, 'id' | 'articleId' | 'articleCover'> & {
  id: ApiId
  articleId: ApiId
  articleCover?: string | null
}

function mapUserComment(value: UserCommentApiDTO): UserCommentVO {
  return {
    ...value,
    id: normalizeId(value.id, 'comment id'),
    articleId: normalizeId(value.articleId, 'comment article id'),
    articleCover: safeImageUrl(value.articleCover)
  }
}

function mapCommentPage(page: SpringPage<UserCommentApiDTO>): SpringPage<UserCommentVO> {
  return { ...page, content: (page.content ?? []).map(mapUserComment) }
}

export const COLLECTION_ARTICLE_MEDIA_TYPES = ['VIDEO', 'MUSIC', 'GALLERY', 'GAME', 'LITERATURE'] as const
export type CollectionArticleType = (typeof COLLECTION_ARTICLE_MEDIA_TYPES)[number]
export const COLLECTION_MAX_KEYWORD_LENGTH = 100
export const AUTHOR_WORKS_SORT_OPTIONS = ['LATEST', 'VIEWS', 'LIKES'] as const
export type AuthorWorksSort = (typeof AUTHOR_WORKS_SORT_OPTIONS)[number]
export const AUTHOR_WORKS_MAX_KEYWORD_LENGTH = COLLECTION_MAX_KEYWORD_LENGTH

export interface UserContentRequest {
  page?: number
  size?: number
  /** 作品类型；省略或为 ALL 时查询全部五类作品。 */
  type?: ContentSummary['type'] | 'ALL' | null
  /** 作品排序；省略或为 LATEST 时按最新发布时间倒序，仅用于 fetchUserArticles。 */
  sort?: AuthorWorksSort | null
  /** 可选收藏夹 ID；仅用于 fetchUserFavorites，省略时返回去重后的全部收藏。 */
  collectionId?: ApiId | null
  /** 可选关键词（最多 100 字，按标题或标签不区分大小写匹配）；用于 fetchUserArticles 和 fetchUserFavorites。 */
  keyword?: string | null
}

function normalizeCollectionArticleType(raw?: string | null): CollectionArticleType | undefined {
  if (!raw) return undefined
  const normalized = raw.trim().toUpperCase()
  if (!normalized || normalized === 'ALL') return undefined
  return (COLLECTION_ARTICLE_MEDIA_TYPES as readonly string[]).includes(normalized)
    ? (normalized as CollectionArticleType)
    : undefined
}

function normalizeAuthorWorksSort(raw?: string | null): AuthorWorksSort | undefined {
  if (!raw) return undefined
  const normalized = raw.trim().toUpperCase()
  if (!normalized || normalized === 'LATEST') return undefined
  return (AUTHOR_WORKS_SORT_OPTIONS as readonly string[]).includes(normalized)
    ? (normalized as AuthorWorksSort)
    : undefined
}

function normalizeCollectionKeyword(raw?: string | null): string | undefined {
  if (!raw) return undefined
  const trimmed = raw.trim().slice(0, COLLECTION_MAX_KEYWORD_LENGTH)
  return trimmed || undefined
}

export interface UserContentServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
}

function mapPage(page: SpringPage<ContentSummary>): SpringPage<UserContentItem> {
  return { ...page, content: (page.content ?? []).map(mapContentSummaryToFeedItem) }
}

/** 查询用户发布的作品，论坛帖子由论坛 API 提供。 */
export async function fetchUserArticles(
  userId: ApiId,
  request: UserContentRequest = {},
  options: UserContentServiceOptions = {}
): Promise<SpringPage<UserContentItem>> {
  const page = request.page ?? 1
  const size = request.size ?? 20
  const sort = normalizeAuthorWorksSort(request.sort)
  const keyword = normalizeCollectionKeyword(request.keyword)
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<SpringPage<ContentSummary>>(
      `/api/v1/content/authors/${encodeURIComponent(normalizeId(userId, 'user id'))}/articles`,
      buildOptions({
        apiBase: options.apiBase,
        query: {
          page,
          size,
          type: normalizeCollectionArticleType(request.type),
          ...(sort ? { sort } : {}),
          ...(keyword ? { keyword } : {})
        }
      })
    ),
    'api.content.fetchUserArticles'
  )
  return mapPage(result)
}

/** 用户收藏的文章列表（可选按收藏夹 ID、作品类型和关键词筛选） */
export async function fetchUserFavorites(
  userId: ApiId,
  request: UserContentRequest = {},
  options: UserContentServiceOptions = {}
): Promise<SpringPage<UserContentItem>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const collectionId = request.collectionId != null && String(request.collectionId).trim()
    ? normalizeId(request.collectionId, 'collection id')
    : undefined
  const type = normalizeCollectionArticleType(request.type)
  const keyword = normalizeCollectionKeyword(request.keyword)
  const result = await unwrap(
    () => fetcher<SpringPage<ContentSummary>>(
      `/api/v1/collections/users/${encodeURIComponent(normalizeId(userId, 'user id'))}/articles`,
      buildOptions({
        apiBase: options.apiBase,
        query: {
          page: request.page,
          size: request.size,
          ...(collectionId ? { collectionId } : {}),
          ...(type ? { type } : {}),
          ...(keyword ? { keyword } : {})
        }
      })
    ),
    'api.content.fetchUserFavorites'
  )
  return mapPage(result)
}

/** 用户发布的评论列表，每条带关联文章信息 */
export async function fetchUserComments(
  userId: ApiId,
  request: UserContentRequest = {},
  options: UserContentServiceOptions = {}
): Promise<SpringPage<UserCommentVO>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<SpringPage<UserCommentApiDTO>>(
      `/api/v1/interaction/users/${encodeURIComponent(normalizeId(userId, 'user id'))}/comments`,
      buildOptions({
        apiBase: options.apiBase,
        query: { page: request.page, size: request.size }
      })
    ),
    'api.content.fetchUserComments'
  ).then(mapCommentPage)
}
