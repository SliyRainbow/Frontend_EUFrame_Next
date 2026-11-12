/**
 * 搜索服务层：对接 euframe-search 模块的 /api/search/** 端点。
 *
 * 后端契约：
 *   GET /api/search/suggest?keyword=                          -> Result<List<String>>
 *   GET /api/search/result?keyword=&type=&page=1&size=20      -> Result<Page<ContentSearchView.Item | Topic | User>>
 *   type=ALL returns one ordered page across the five article types.
 *
 * 设计说明：
 * - 仅做"传输 + 解包 + 类型映射"，不做 UI 业务（业务在 composable / 页面里）。
 * - 请求复用共享 HTTP 助手，携带凭据并支持取消。
 * - 搜索视图保留分类卡片需要的封面尺寸、统计与媒体预览，统一交给现有卡片 mapper。
 */
import type { ContentFeedItem, ContentFeedPreview } from '../../content/model/content-feed'
import { safeImageUrl } from '../../../utils/safe-url'
import { normalizeId, type ApiId } from '../../../utils/id'
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher, type FetchOptions } from '../../../services/http'

export type SearchResultType = 'ALL' | 'VIDEO' | 'MUSIC' | 'LITERATURE' | 'GALLERY' | 'GAME' | 'USER' | 'TOPIC'

/** 与后端 ContentSearchView.Item 字段对齐。 */
export interface SearchContentItem {
  id: string
  authorId: string
  authorNickname: string | null
  authorAvatar: string | null
  title: string
  summary: string | null
  coverUrl: string | null
  type: 'VIDEO' | 'MUSIC' | 'LITERATURE' | 'GALLERY' | 'GAME'
  rating: 'GENERAL' | 'TEEN' | 'MATURE' | 'ADULT'
  tags: string[]
  viewCount: number
  likeCount: number
  createdAt: string
  updatedAt: string
  coverWidth?: number | null
  coverHeight?: number | null
  preview?: ContentFeedPreview | null
  commentCount?: number
  favoriteCount?: number
  publishedAt?: string | null
}

/**
 * 用户搜索公开投影，只包含卡片展示字段。
 */
export interface SearchUser {
  id: string
  nickname: string | null
  username: string | null
  avatar: string | null
  bio: string | null
  level: number | null
}

type SearchContentApiItem = Omit<SearchContentItem, 'id' | 'authorId' | 'authorAvatar' | 'coverUrl'> & {
  id: ApiId
  authorId: ApiId
  authorAvatar: string | null
  coverUrl: string | null
}

type SearchUserApiItem = Omit<SearchUser, 'id' | 'avatar'> & {
  id: ApiId
  avatar: string | null
}

/** 与后端 ForumSearchView.Item 对齐（论坛帖子搜索卡片，字段自足）。 */
export interface SearchTopicItem {
  id: string
  boardSlug: string
  boardName: string
  title: string
  excerpt: string
  authorId: string
  authorNickname: string | null
  authorAvatar: string | null
  viewCount: number
  replyCount: number
  lastReplyAt: string
  createdAt: string
}

type SearchTopicApiItem = Omit<SearchTopicItem, 'id' | 'authorId' | 'authorAvatar'> & {
  id: ApiId
  authorId: ApiId
  authorAvatar: string | null
}

function mapSearchTopicItem(item: SearchTopicApiItem): SearchTopicItem {
  return {
    ...item,
    id: normalizeId(item.id, 'topic id'),
    authorId: normalizeId(item.authorId, 'author id'),
    authorAvatar: safeImageUrl(item.authorAvatar)
  }
}

function mapSearchContentItem(item: SearchContentApiItem): SearchContentItem {
  return {
    ...item,
    id: normalizeId(item.id, 'content id'),
    authorId: normalizeId(item.authorId, 'author id'),
    authorAvatar: safeImageUrl(item.authorAvatar),
    coverUrl: safeImageUrl(item.coverUrl)
  }
}

function mapSearchUser(item: SearchUserApiItem): SearchUser {
  return { ...item, id: normalizeId(item.id, 'user id'), avatar: safeImageUrl(item.avatar) }
}

type SearchApiItem = SearchContentApiItem | SearchTopicApiItem | SearchUserApiItem
type SearchItem = SearchContentItem | SearchTopicItem | SearchUser

function mapSearchResultItem(item: SearchApiItem): SearchItem {
  if ('boardSlug' in item) return mapSearchTopicItem(item)
  if ('type' in item) return mapSearchContentItem(item)
  return mapSearchUser(item)
}

/** 与 Spring Data Page 对齐：仅保留前端需要的字段 */
export interface SearchPage<T> {
  content: T[]
  totalElements: number
  totalPages: number
  number: number
  size: number
  first: boolean
  last: boolean
}

export type SearchFetchOptions = FetchOptions
export type SearchFetcher = Fetcher

export interface SearchServiceOptions {
  apiBase?: string
  fetcher?: SearchFetcher
  signal?: AbortSignal
}

export interface SearchResultRequest {
  keyword: string
  tag?: string
  type: SearchResultType
  page?: number
  size?: number
}

function emptyPage<T>(size: number): SearchPage<T> {
  return {
    content: [],
    totalElements: 0,
    totalPages: 0,
    number: 0,
    size,
    first: true,
    last: true
  }
}

export async function fetchSuggestions(keyword: string, options: SearchServiceOptions = {}): Promise<string[]> {
  const trimmed = keyword.trim()
  if (!trimmed) return []
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const data = await unwrap(
    () => fetcher<string[]>('/api/search/suggest', buildOptions({ apiBase: options.apiBase, signal: options.signal, query: { keyword: trimmed } })),
    'api.search.fetchSuggestions'
  )
  return Array.isArray(data) ? data : []
}

export async function fetchSearchResult<T extends SearchItem = SearchItem>(
  request: SearchResultRequest,
  options: SearchServiceOptions = {}
): Promise<SearchPage<T>> {
  const trimmed = request.keyword.trim()
  const size = request.size ?? 20
  const tag = request.tag?.trim()
  if (!trimmed && !tag) return emptyPage<T>(size)
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = request.page ?? 1
  const data = await unwrap(
    () => fetcher<SearchPage<SearchApiItem> | null>('/api/search/result', buildOptions({ apiBase: options.apiBase, signal: options.signal, query: {
      keyword: trimmed,
      ...(tag ? { tag } : {}),
      type: request.type,
      page,
      size
    } })),
    'api.search.fetchSearchResult'
  )
  if (!data) return emptyPage<T>(size)
  return {
    // The request's type selects this union member; normalize transport IDs before
    // narrowing to the caller's corresponding result type.
    content: (data.content ?? []).map(mapSearchResultItem) as T[],
    totalElements: data.totalElements ?? 0,
    totalPages: data.totalPages ?? 0,
    number: data.number ?? page - 1,
    size: data.size ?? size,
    first: data.first ?? page === 1,
    last: data.last ?? true
  }
}

/**
 * 把正式搜索视图适配成现有卡片模型。
 *
 * 作者、封面和媒体预览由后端批量补齐，组件无需逐卡发起额外请求。
 */
export function mapSearchContentToFeedItem(content: SearchContentItem): ContentFeedItem {
  return {
    id: normalizeId(content.id, 'content id'),
    authorId: normalizeId(content.authorId, 'author id'),
    title: content.title,
    coverUrl: safeImageUrl(content.coverUrl),
    coverWidth: content.coverWidth ?? null,
    coverHeight: content.coverHeight ?? null,
    summary: content.summary,
    type: content.type,
    viewCount: content.viewCount,
    likeCount: content.likeCount,
    commentCount: content.commentCount ?? 0,
    favoriteCount: content.favoriteCount ?? 0,
    createdAt: content.publishedAt ?? content.createdAt,
    authorNickname: content.authorNickname ?? null,
    authorAvatar: safeImageUrl(content.authorAvatar),
    tags: content.tags,
    preview: content.preview ?? null
  }
}
