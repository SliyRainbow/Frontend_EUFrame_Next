/**
 * 用户内容服务：用户主页 4 个 tab 的真实数据接口。
 *
 * 后端契约：
 *   GET /api/content/authors/{userId}/articles                Result<Page<ContentSearchView.Item>>
 *     - 查询参数 type 可选（VIDEO/MUSIC/GALLERY/GAME/LITERATURE）
 *     - 不传 type 默认返回所有类型
 *   GET /api/collections/users/{userId}/articles              Result<Page<ContentSearchView.Item>>
 *   GET /api/interaction/users/{userId}/comments              Result<Page<UserCommentView>>
 *
 * 分页：page 1-indexed（前端友好），size 默认 20。
 *
 * 注意作品 tab vs 帖子 tab 的语义：
 *   - works  = type 不传 + 客户端过滤掉 POST（前端过滤）。或者后端日后新增 ?excludeType=POST
 *     现在的简单做法：works 拉默认列表，前端把 type=POST 的过滤掉
 *   - posts  = type=POST，单独走一遍
 *
 * 评论 tab 的字段不同，每条是 Map：
 *   { id, content, createTime, articleId, articleTitle, articleType, articleCover? }
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher, type SpringPage } from '../../../services/http'
import { safeImageUrl } from '../../../utils/safe-url'
import { mapSearchContentToFeedItem, type SearchContentItem } from '../../../services/search/search'
import type { ContentFeedItem } from '../model/content-feed'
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

export interface UserContentRequest {
  page?: number
  size?: number
  /** 内容类型过滤：'VIDEO' | 'MUSIC' | 'GALLERY' | 'GAME' | 'LITERATURE' | 'POST'，不传返回全部 */
  type?: string
}

export interface UserContentServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
}

function emptyPage<T>(page: number, size: number): SpringPage<T> {
  return { content: [], totalElements: 0, totalPages: 0, number: Math.max(0, page - 1), size, first: true, last: true, empty: true, numberOfElements: 0 }
}

function mapPage(page: SpringPage<SearchContentItem>): SpringPage<UserContentItem> {
  return { ...page, content: (page.content ?? []).map(mapSearchContentToFeedItem) }
}

/** 用户发布的文章列表（作品 / 帖子共用，靠 type 区分） */
export async function fetchUserArticles(
  userId: ApiId,
  request: UserContentRequest = {},
  options: UserContentServiceOptions = {}
): Promise<SpringPage<UserContentItem>> {
  const page = request.page ?? 1
  const size = request.size ?? 20
  if (request.type?.toUpperCase() === 'POST') return emptyPage(page, size)
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<SpringPage<SearchContentItem>>(
      `/api/content/authors/${encodeURIComponent(normalizeId(userId, 'user id'))}/articles`,
      buildOptions({
        apiBase: options.apiBase,
        query: { page, size, type: request.type }
      })
    ),
    'api.content.fetchUserArticles'
  )
  return mapPage(result)
}

/** 用户收藏的文章列表 */
export async function fetchUserFavorites(
  userId: ApiId,
  request: UserContentRequest = {},
  options: UserContentServiceOptions = {}
): Promise<SpringPage<UserContentItem>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<SpringPage<SearchContentItem>>(
      `/api/collections/users/${encodeURIComponent(normalizeId(userId, 'user id'))}/articles`,
      buildOptions({
        apiBase: options.apiBase,
        query: { page: request.page, size: request.size }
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
      `/api/interaction/users/${encodeURIComponent(normalizeId(userId, 'user id'))}/comments`,
      buildOptions({
        apiBase: options.apiBase,
        query: { page: request.page, size: request.size }
      })
    ),
    'api.content.fetchUserComments'
  ).then(mapCommentPage)
}
