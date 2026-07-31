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

export type SearchResultType = 'VIDEO' | 'MUSIC' | 'GALLERY' | 'USER'

/** 与后端 ContentSearchView.Item 字段对齐。 */
export interface SearchContentItem {
  id: number
  authorId: number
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
  id: number
  nickname: string | null
  username: string | null
  avatar: string | null
  bio: string | null
  level: number | null
}

/** 与后端 com.eypasoft.euframe.search.dto.SearchResponse 对齐 */
export interface SearchOverview {
  videos: SearchContentItem[]
  musics: SearchContentItem[]
  galleries: SearchContentItem[]
  users: SearchUser[]
  videoCount: number
  musicCount: number
  galleryCount: number
  userCount: number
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

async function unwrap<T>(promise: Promise<ApiResult<T>>, fallbackMessage: string): Promise<T> {
  const result = await promise
  if (result.code !== 200) throw new Error(result.message || fallbackMessage)
  return result.data
}

const EMPTY_OVERVIEW: SearchOverview = {
  videos: [],
  musics: [],
  galleries: [],
  users: [],
  videoCount: 0,
  musicCount: 0,
  galleryCount: 0,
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
    fetcher<string[]>('/api/search/suggest', buildOptions(options.apiBase, { keyword: trimmed })),
    '获取搜索建议失败'
  )
  return Array.isArray(data) ? data : []
}

export async function fetchSearchOverview(keyword: string, options: SearchServiceOptions = {}): Promise<SearchOverview> {
  const trimmed = keyword.trim()
  if (!trimmed) return { ...EMPTY_OVERVIEW }
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const data = await unwrap(
    fetcher<SearchOverview | null>('/api/search/overview', buildOptions(options.apiBase, { keyword: trimmed })),
    '搜索概览加载失败'
  )
  if (!data) return { ...EMPTY_OVERVIEW }
  return {
    videos: data.videos ?? [],
    musics: data.musics ?? [],
    galleries: data.galleries ?? [],
    users: data.users ?? [],
    videoCount: data.videoCount ?? 0,
    musicCount: data.musicCount ?? 0,
    galleryCount: data.galleryCount ?? 0,
    userCount: data.userCount ?? 0
  }
}

export async function fetchSearchResult<T = SearchContentItem | SearchUser>(
  request: SearchResultRequest,
  options: SearchServiceOptions = {}
): Promise<SearchPage<T>> {
  const trimmed = request.keyword.trim()
  const size = request.size ?? 20
  if (!trimmed) return emptyPage<T>(size)
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = request.page ?? 1
  const data = await unwrap(
    fetcher<SearchPage<T> | null>('/api/search/result', buildOptions(options.apiBase, {
      keyword: trimmed,
      type: request.type,
      page,
      size
    })),
    '搜索结果加载失败'
  )
  if (!data) return emptyPage<T>(size)
  return {
    content: data.content ?? [],
    totalElements: data.totalElements ?? 0,
    totalPages: data.totalPages ?? 0,
    number: data.number ?? page - 1,
    size: data.size ?? size,
    first: data.first ?? page === 1,
    last: data.last ?? true
  }
}

/**
 * 把正式搜索视图适配成现有卡片模型。作者详情由后续批量作者目录查询补齐。
 */
export function mapSearchContentToFeedItem(content: SearchContentItem): ContentFeedItem {
  return {
    id: content.id,
    authorId: content.authorId,
    title: content.title,
    coverUrl: content.coverUrl,
    summary: content.summary,
    type: content.type,
    viewCount: content.viewCount,
    likeCount: content.likeCount,
    commentCount: 0,
    favoriteCount: 0,
    createdAt: content.createdAt,
    authorNickname: content.authorNickname ?? null,
    authorAvatar: content.authorAvatar ?? null,
    tags: content.tags,
    preview: null
  }
}
