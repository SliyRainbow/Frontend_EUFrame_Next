import { requestNoContent, buildOptions, getDefaultFetcher, unwrap, type Fetcher, type SpringPage } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import { mapContentTagRef, type ApiContentTagRef } from './tagWire'
import type {
  AdminContentTag,
  AdminContentTagPage,
  ContentSearchEngineStatus,
  ContentTagAliasCandidate,
  ContentTagAliasResult,
  ContentTagRef
} from '../model/tag'

/**
 * 后台标签与检索同义词治理接口（编辑及以上角色可访问）。
 *
 *   GET    /api/v1/admin/content/tags?keyword&page&size             -> 分页标签列表（按用量倒序）
 *   GET    /api/v1/admin/content/tags/candidates?limit              -> 算法挖掘潜在同义词候选
 *   PUT    /api/v1/admin/content/tags/exclusions                    -> 标记两个标签并非同义词（永久跳过）
 *   GET    /api/v1/admin/content/tags/{id}/aliases                  -> 查询规范标签下属同义词
 *   POST   /api/v1/admin/content/tags/{id}/aliases { aliasName }    -> 按名称直接新增或归并同义词
 *   PUT    /api/v1/admin/content/tags/{id}/alias { canonicalTagId } -> 将已有标签并入目标规范标签
 *   DELETE /api/v1/admin/content/tags/{id}/alias                    -> 解除同义词映射
 *   GET    /api/v1/admin/content/search/status                      -> 读取全文检索引擎与同义词状态
 *   POST   /api/v1/admin/content/search/reindex?full                -> 触发同义词与索引即时同步或全量重建
 */
const BASE_PATH = '/api/v1/admin/content/tags'
const CANDIDATES_PATH = '/api/v1/admin/content/tags/candidates'
const EXCLUSIONS_PATH = '/api/v1/admin/content/tags/exclusions'
const SEARCH_STATUS_PATH = '/api/v1/admin/content/search/status'
const SEARCH_REINDEX_PATH = '/api/v1/admin/content/search/reindex'

interface ApiAdminContentTag extends ApiContentTagRef {
  usageCount: number
  canonical: ApiContentTagRef | null
  aliasCount: number
}

interface ApiAliasResult {
  alias: ApiContentTagRef
  canonical: ApiContentTagRef
  movedArticles: number
}

interface ApiAliasCandidate {
  alias: ApiAdminContentTag
  canonical: ApiAdminContentTag
  reasonCode: string
  confidencePercent: number
  sharedArticles: number
}

interface ApiSearchEngineStatus {
  activeEngine: string
  meilisearchConfigured: boolean
  meilisearchHealthy: boolean
  indexReady: boolean
  indexedDocuments: number
  activeSynonymGroups: number
  lastSyncedAt: string | null
}

export type AdminContentTagFilter = 'ALL' | 'WITH_ALIASES' | 'ALIASED' | 'ONBOARDING'

export interface ContentTagAdminRequestOptions {
  apiBase?: string
  signal?: AbortSignal
  fetcher?: Fetcher
  silent?: boolean
}

function tagPath(tagId: ApiId, suffix: string): string {
  return `${BASE_PATH}/${encodeURIComponent(normalizeId(tagId, 'tag id'))}/${suffix}`
}

function mapAdminTag(tag: ApiAdminContentTag): AdminContentTag {
  return {
    ...mapContentTagRef(tag),
    usageCount: Math.max(0, Number(tag.usageCount) || 0),
    canonical: tag.canonical ? mapContentTagRef(tag.canonical) : null,
    aliasCount: Math.max(0, Number(tag.aliasCount) || 0)
  }
}

function mapAliasResult(result: ApiAliasResult): ContentTagAliasResult {
  return {
    alias: mapContentTagRef(result.alias),
    canonical: mapContentTagRef(result.canonical),
    movedArticles: Math.max(0, Number(result.movedArticles) || 0)
  }
}

function mapSearchStatus(raw: ApiSearchEngineStatus): ContentSearchEngineStatus {
  return {
    activeEngine: raw.activeEngine === 'MEILISEARCH' ? 'MEILISEARCH' : 'POSTGRES_FALLBACK',
    meilisearchConfigured: Boolean(raw.meilisearchConfigured),
    meilisearchHealthy: Boolean(raw.meilisearchHealthy),
    indexReady: Boolean(raw.indexReady),
    indexedDocuments: Math.max(0, Number(raw.indexedDocuments) || 0),
    activeSynonymGroups: Math.max(0, Number(raw.activeSynonymGroups) || 0),
    lastSyncedAt: typeof raw.lastSyncedAt === 'string' && raw.lastSyncedAt.trim() ? raw.lastSyncedAt : null
  }
}

/** page 从 1 开始；keyword 按名字与下属同义词模糊匹配（% 和 _ 按字面），filter 支持全表服务端精准分页筛选。 */
export async function fetchAdminContentTags(
  request: { keyword?: string, filter?: AdminContentTagFilter, page?: number, size?: number } = {},
  options: ContentTagAdminRequestOptions = {}
): Promise<AdminContentTagPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<SpringPage<ApiAdminContentTag>>(BASE_PATH, buildOptions({
      apiBase: options.apiBase, signal: options.signal,
      query: {
        keyword: request.keyword?.trim() || undefined,
        filter: request.filter && request.filter !== 'ALL' ? request.filter : undefined,
        page: request.page,
        size: request.size
      }
    })),
    'api.admin.fetchAdminContentTags'
  )
  return {
    items: (page?.content ?? []).map(mapAdminTag),
    page: (page?.number ?? 0) + 1,
    totalPages: page?.totalPages ?? 0,
    totalElements: page?.totalElements ?? 0
  }
}

export async function fetchContentTagAliases(tagId: ApiId, options: ContentTagAdminRequestOptions = {}): Promise<ContentTagRef[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const aliases = await unwrap(
    () => fetcher<ApiContentTagRef[]>(tagPath(tagId, 'aliases'), buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.admin.fetchContentTagAliases'
  )
  return (aliases ?? []).map(mapContentTagRef)
}

export async function aliasContentTag(
  tagId: ApiId,
  canonicalTagId: ApiId,
  options: ContentTagAdminRequestOptions = {}
): Promise<ContentTagAliasResult> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<ApiAliasResult>(tagPath(tagId, 'alias'), buildOptions({
      apiBase: options.apiBase, signal: options.signal,
      method: 'PUT',
      body: { canonicalTagId: normalizeId(canonicalTagId, 'canonical tag id') }
    })),
    'api.admin.aliasContentTag'
  )
  return mapAliasResult(result)
}

export async function addContentTagAliasByName(
  canonicalTagId: ApiId,
  aliasName: string,
  options: ContentTagAdminRequestOptions = {}
): Promise<ContentTagAliasResult> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<ApiAliasResult>(tagPath(canonicalTagId, 'aliases'), buildOptions({
      apiBase: options.apiBase, signal: options.signal,
      method: 'POST',
      body: { aliasName: aliasName.trim() }
    })),
    'api.admin.addContentTagAliasByName'
  )
  return mapAliasResult(result)
}

export async function removeContentTagAlias(tagId: ApiId, options: ContentTagAdminRequestOptions = {}): Promise<void> {
  await requestNoContent(tagPath(tagId, 'alias'), { ...options, method: 'DELETE' }, 'api.admin.removeContentTagAlias')
}

export async function fetchContentTagCandidates(
  limit = 12,
  options: ContentTagAdminRequestOptions = {}
): Promise<ContentTagAliasCandidate[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const items = await unwrap(
    () => fetcher<ApiAliasCandidate[]>(CANDIDATES_PATH, buildOptions({
      apiBase: options.apiBase, signal: options.signal,
      query: { limit }
    })),
    'api.admin.fetchContentTagCandidates',
    { silent: options.silent }
  )
  return (items ?? []).map(item => ({
    alias: mapAdminTag(item.alias),
    canonical: mapAdminTag(item.canonical),
    reasonCode: item.reasonCode || 'NAME_SIMILARITY',
    confidencePercent: Math.max(0, Math.min(100, Number(item.confidencePercent) || 0)),
    sharedArticles: Math.max(0, Number(item.sharedArticles) || 0)
  }))
}

export async function excludeContentTagCandidatePair(
  firstTagId: ApiId,
  secondTagId: ApiId,
  options: ContentTagAdminRequestOptions = {}
): Promise<void> {
  await requestNoContent(
    EXCLUSIONS_PATH,
    {
      ...options,
      method: 'PUT',
      body: {
        firstTagId: normalizeId(firstTagId, 'first tag id'),
        secondTagId: normalizeId(secondTagId, 'second tag id')
      }
    },
    'api.admin.excludeContentTagCandidatePair'
  )
}

export async function fetchContentSearchEngineStatus(
  options: ContentTagAdminRequestOptions = {}
): Promise<ContentSearchEngineStatus> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const status = await unwrap(
    () => fetcher<ApiSearchEngineStatus>(SEARCH_STATUS_PATH, buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.admin.fetchContentSearchEngineStatus',
    { silent: options.silent }
  )
  return mapSearchStatus(status)
}

export async function synchronizeContentSearchIndex(
  full = false,
  options: ContentTagAdminRequestOptions = {}
): Promise<ContentSearchEngineStatus> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const status = await unwrap(
    () => fetcher<ApiSearchEngineStatus>(SEARCH_REINDEX_PATH, buildOptions({
      apiBase: options.apiBase, signal: options.signal,
      method: 'POST',
      query: { full: full || undefined }
    })),
    'api.admin.synchronizeContentSearchIndex'
  )
  return mapSearchStatus(status)
}
