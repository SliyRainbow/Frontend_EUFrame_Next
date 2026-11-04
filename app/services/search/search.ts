/**
 * 搜索服务层：对接 euframe-search 模块的 /api/search/** 端点。
 *
 * 后端契约：
 *   GET /api/search/suggest?keyword=                          -> Result<List<String>>
 *   GET /api/search/overview?keyword=                         -> Result<SearchResponse>
 *   GET /api/search/result?keyword=&type=&page=1&size=20      -> Result<Page<ContentSearchView.Item | User>>
 *
 * 设计说明：
 * - 仅做"传输 + 解包 + 类型映射"，不做 UI 业务（业务在 composable / 页面里）。
 * - 与 [features/content/model/content-feed.ts](../content/content-feed.ts) 保持同款 fetcher 注入风格，便于单测桩件。
 * - 后端 overview 返回正式内容搜索视图，通过 `mapSearchContentToFeedItem`
 *   适配回 [ContentFeedItem](../content/content-feed.ts) 让现有卡片 mapper 可以复用。
 */
import type { ApiResult, ContentFeedItem } from '../../features/content/model/content-feed'
import { safeImageUrl } from '../../utils/safe-url'
import { normalizeId, type ApiId } from '../../utils/id'
import { unwrap } from '../http'

export type SearchResultType = 'VIDEO' | 'MUSIC' | 'LITERATURE' | 'GALLERY' | 'USER' | 'TOPIC'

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
}

/**
 * 与后端 com.eypasoft.euframe.user.entity.User 对齐，
 * 但前端只声明展示用字段，避免在 UI 层意外用到 password / role / 资产等敏感属性。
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
  if ('coverUrl' in item) return mapSearchContentItem(item)
  return mapSearchUser(item)
}

/** 与后端 com.eypasoft.euframe.search.dto.SearchResponse 对齐 */
export interface SearchOverview {
  videos: SearchContentItem[]
  musics: SearchContentItem[]
  /** 小说：作品信息或某个已发布章节的正文命中 */
  literatures: SearchContentItem[]
  galleries: SearchContentItem[]
  topics: SearchTopicItem[]
  users: SearchUser[]
  videoCount: number
  musicCount: number
  literatureCount: number
  galleryCount: number
  topicCount: number
  userCount: number
}

type SearchOverviewApi = Omit<SearchOverview, 'videos' | 'musics' | 'literatures' | 'galleries' | 'topics' | 'users'> & {
  videos: SearchContentApiItem[]
  musics: SearchContentApiItem[]
  literatures?: SearchContentApiItem[]
  galleries: SearchContentApiItem[]
  topics: SearchTopicApiItem[]
  users: SearchUserApiItem[]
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

export interface SearchFetchOptions {
  baseURL?: string
  query?: Record<string, string | number | undefined>
}

export type SearchFetcher = <T>(url: string, options?: SearchFetchOptions) => Promise<ApiResult<T>>

export interface SearchServiceOptions {
  apiBase?: string
  fetcher?: SearchFetcher
}

export interface SearchResultRequest {
  keyword: string
  type: SearchResultType
  page?: number
  size?: number
}

function getDefaultFetcher(): SearchFetcher {
  const fetcher = (globalThis as { $fetch?: SearchFetcher }).$fetch
  if (!fetcher) {
    throw new Error('Nuxt $fetch is not available')
  }
  return fetcher
}

function buildOptions(apiBase: string | undefined, query: Record<string, string | number | undefined>): SearchFetchOptions {
  const cleaned = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== undefined && v !== '')) as Record<string, string | number>
  return apiBase ? { baseURL: apiBase, query: cleaned } : { query: cleaned }
}

const EMPTY_OVERVIEW: SearchOverview = {
  videos: [],
  musics: [],
  literatures: [],
  galleries: [],
  topics: [],
  users: [],
  videoCount: 0,
  musicCount: 0,
  literatureCount: 0,
  galleryCount: 0,
  topicCount: 0,
  userCount: 0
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
    () => fetcher<string[]>('/api/search/suggest', buildOptions(options.apiBase, { keyword: trimmed })),
    'api.search.fetchSuggestions'
  )
  return Array.isArray(data) ? data : []
}

export async function fetchSearchOverview(keyword: string, options: SearchServiceOptions = {}): Promise<SearchOverview> {
  const trimmed = keyword.trim()
  if (!trimmed) return { ...EMPTY_OVERVIEW }
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const data = await unwrap(
    () => fetcher<SearchOverviewApi | null>('/api/search/overview', buildOptions(options.apiBase, { keyword: trimmed })),
    'api.search.fetchSearchOverview'
  )
  if (!data) return { ...EMPTY_OVERVIEW }
  return {
    videos: (data.videos ?? []).map(mapSearchContentItem),
    musics: (data.musics ?? []).map(mapSearchContentItem),
    literatures: (data.literatures ?? []).map(mapSearchContentItem),
    galleries: (data.galleries ?? []).map(mapSearchContentItem),
    topics: (data.topics ?? []).map(mapSearchTopicItem),
    users: (data.users ?? []).map(mapSearchUser),
    videoCount: data.videoCount ?? 0,
    musicCount: data.musicCount ?? 0,
    literatureCount: data.literatureCount ?? 0,
    galleryCount: data.galleryCount ?? 0,
    topicCount: data.topicCount ?? 0,
    userCount: data.userCount ?? 0
  }
}

export async function fetchSearchResult<T extends SearchItem = SearchItem>(
  request: SearchResultRequest,
  options: SearchServiceOptions = {}
): Promise<SearchPage<T>> {
  const trimmed = request.keyword.trim()
  const size = request.size ?? 20
  if (!trimmed) return emptyPage<T>(size)
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = request.page ?? 1
  const data = await unwrap(
    () => fetcher<SearchPage<SearchApiItem> | null>('/api/search/result', buildOptions(options.apiBase, {
      keyword: trimmed,
      type: request.type,
      page,
      size
    })),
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
 * <p>作者昵称/头像由后端的内容查询服务一页一次批量补齐后直接下发，前端不再另查一遍。
 * 这两个字段曾经后端压根没下发，作品与收藏列表的卡片上全是「未知用户」。</p>
 */
export function mapSearchContentToFeedItem(content: SearchContentItem): ContentFeedItem {
  return {
    id: normalizeId(content.id, 'content id'),
    authorId: normalizeId(content.authorId, 'author id'),
    title: content.title,
    coverUrl: safeImageUrl(content.coverUrl),
    summary: content.summary,
    type: content.type,
    viewCount: content.viewCount,
    likeCount: content.likeCount,
    commentCount: 0,
    favoriteCount: 0,
    createdAt: content.createdAt,
    authorNickname: content.authorNickname ?? null,
    authorAvatar: safeImageUrl(content.authorAvatar),
    tags: content.tags,
    preview: null
  }
}
