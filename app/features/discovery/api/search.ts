/**
 * 作品、论坛和用户搜索 API。
 *
 * 复用共享 HTTP 传输并规范化标识符与图片地址；作品摘要和卡片转换使用内容模块的共同模型。
 */
import type { ContentSummary } from '../../content/model/summary'
import { safeImageUrl } from '../../../utils/safeUrl'
import { normalizeId, type ApiId } from '../../../utils/id'
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'

export type SearchResultType = 'ALL' | 'VIDEO' | 'MUSIC' | 'LITERATURE' | 'GALLERY' | 'GAME' | 'USER' | 'TOPIC'
export type SearchSort = 'RELEVANCE' | 'NEWEST' | 'POPULAR'
export type SearchPublishedWithin = 'ALL' | 'DAY' | 'WEEK' | 'MONTH' | 'YEAR'

export const SEARCH_SORT_OPTIONS: readonly SearchSort[] = ['RELEVANCE', 'NEWEST', 'POPULAR'] as const
export const SEARCH_PUBLISHED_WITHIN_OPTIONS: readonly SearchPublishedWithin[] = ['ALL', 'DAY', 'WEEK', 'MONTH', 'YEAR'] as const
export const SEARCH_MAX_TAGS = 10
export const SEARCH_MAX_TAG_LENGTH = 60

export function parseSearchSort(value?: string | null): SearchSort | undefined {
  if (!value) return undefined
  const normalized = value.trim().toUpperCase()
  return SEARCH_SORT_OPTIONS.find(option => option === normalized)
}

export function parseSearchPublishedWithin(value?: string | null): SearchPublishedWithin | undefined {
  if (!value) return undefined
  const normalized = value.trim().toUpperCase()
  return SEARCH_PUBLISHED_WITHIN_OPTIONS.find(option => option === normalized)
}

/**
 * 规范化多标签列表：支持逗号分隔或字符串数组，去空白、丢弃超长项（>60 字符）、
 * 按大小写不敏感去重并保留首次出现写法，最多保留 10 个。
 */
export function normalizeSearchTags(input?: string | readonly (string | null | undefined)[] | null): string[] {
  if (!input) return []
  const rawEntries = typeof input === 'string' ? [input] : input
  const result: string[] = []
  const seen = new Set<string>()
  for (const entry of rawEntries) {
    if (!entry) continue
    for (const piece of entry.split(',')) {
      const trimmed = piece.trim()
      if (!trimmed || trimmed.length > SEARCH_MAX_TAG_LENGTH) continue
      const key = trimmed.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      result.push(trimmed)
      if (result.length >= SEARCH_MAX_TAGS) return result
    }
  }
  return result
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

type SearchContentApiItem = Omit<ContentSummary, 'id' | 'authorId' | 'authorAvatar' | 'coverUrl'> & {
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

function mapContentSummary(item: SearchContentApiItem): ContentSummary {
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
type SearchItem = ContentSummary | SearchTopicItem | SearchUser

function mapSearchResultItem(item: SearchApiItem): SearchItem {
  if ('boardSlug' in item) return mapSearchTopicItem(item)
  if ('type' in item) return mapContentSummary(item)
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

export type SearchFetcher = Fetcher

export interface SearchServiceOptions {
  apiBase?: string
  fetcher?: SearchFetcher
  signal?: AbortSignal
}

export interface SearchResultRequest {
  keyword: string
  tag?: string
  tags?: string[]
  excludeTags?: string[]
  sort?: SearchSort
  publishedWithin?: SearchPublishedWithin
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

export interface SearchOverviewCounts {
  videoCount: number
  musicCount: number
  galleryCount: number
  literatureCount: number
  gameCount: number
  topicCount: number
  userCount: number
}

export async function fetchSearchOverview(
  keyword: string,
  options: SearchServiceOptions = {}
): Promise<SearchOverviewCounts | null> {
  const trimmed = keyword.trim()
  if (!trimmed) return null
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const raw = await unwrap(
    () => fetcher<Partial<Record<keyof SearchOverviewCounts, number>> | null>(
      '/api/v1/search/overview',
      buildOptions({ apiBase: options.apiBase, signal: options.signal, query: { keyword: trimmed } })
    ),
    'api.search.fetchSearchOverview',
    { silent: true }
  )
  if (!raw) return null
  return {
    videoCount: Number(raw.videoCount ?? 0),
    musicCount: Number(raw.musicCount ?? 0),
    galleryCount: Number(raw.galleryCount ?? 0),
    literatureCount: Number(raw.literatureCount ?? 0),
    gameCount: Number(raw.gameCount ?? 0),
    topicCount: Number(raw.topicCount ?? 0),
    userCount: Number(raw.userCount ?? 0)
  }
}

export interface TrendingTerm {
  term: string
  tagId: string | null
  count: number
  score: number
}

interface TrendingTermApiItem {
  term?: string | null
  tagId?: ApiId | null
  count?: number | string | null
  score?: number | string | null
}

export const SEARCH_TRENDING_DEFAULT_LIMIT = 10
export const SEARCH_TRENDING_MAX_LIMIT = 10

export async function fetchTrendingTerms(
  limit = SEARCH_TRENDING_DEFAULT_LIMIT,
  options: SearchServiceOptions = {}
): Promise<TrendingTerm[]> {
  const bounded = Number.isFinite(limit)
    ? Math.max(1, Math.min(Math.trunc(limit), SEARCH_TRENDING_MAX_LIMIT))
    : SEARCH_TRENDING_DEFAULT_LIMIT
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const raw = await unwrap(
    () => fetcher<TrendingTermApiItem[] | null>(
      '/api/v1/search/trending',
      buildOptions({ apiBase: options.apiBase, signal: options.signal, query: { limit: bounded } })
    ),
    'api.search.fetchTrendingTerms',
    { silent: true }
  )
  if (!Array.isArray(raw)) return []
  const items: TrendingTerm[] = []
  for (const entry of raw) {
    if (!entry || typeof entry.term !== 'string') continue
    const term = entry.term.trim()
    if (!term) continue
    items.push({
      term,
      tagId: entry.tagId == null ? null : normalizeId(entry.tagId, 'trending tag id'),
      count: Number(entry.count ?? 0),
      score: Number(entry.score ?? 0)
    })
  }
  return items
}

export async function fetchSuggestions(keyword: string, options: SearchServiceOptions = {}): Promise<string[]> {
  const trimmed = keyword.trim()
  if (!trimmed) return []
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const data = await unwrap(
    () => fetcher<string[]>('/api/v1/search/suggest', buildOptions({ apiBase: options.apiBase, signal: options.signal, query: { keyword: trimmed } })),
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
  const rawLegacyTag = request.tag?.trim() ?? ''
  const legacyTag = rawLegacyTag.length <= SEARCH_MAX_TAG_LENGTH ? rawLegacyTag : ''
  const hasExplicitTags = Array.isArray(request.tags) && request.tags.length > 0
  const normalizedTags = hasExplicitTags
    ? normalizeSearchTags(legacyTag ? [legacyTag, ...request.tags!] : request.tags)
    : []
  const normalizedExcludeTags = normalizeSearchTags(request.excludeTags)
  const sort = parseSearchSort(request.sort)
  const publishedWithin = parseSearchPublishedWithin(request.publishedWithin)

  if (!trimmed && !legacyTag && normalizedTags.length === 0) return emptyPage<T>(size)
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = request.page ?? 1
  const query: Record<string, string | number | boolean | undefined> = {
    keyword: trimmed,
    ...(normalizedTags.length > 0
      ? { tags: normalizedTags.join(',') }
      : legacyTag
        ? { tag: legacyTag }
        : {}),
    ...(normalizedExcludeTags.length > 0 ? { excludeTags: normalizedExcludeTags.join(',') } : {}),
    ...(sort ? { sort } : {}),
    ...(publishedWithin ? { publishedWithin } : {}),
    type: request.type,
    page,
    size
  }
  const data = await unwrap(
    () => fetcher<SearchPage<SearchApiItem> | null>('/api/v1/search/result', buildOptions({ apiBase: options.apiBase, signal: options.signal, query })),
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
