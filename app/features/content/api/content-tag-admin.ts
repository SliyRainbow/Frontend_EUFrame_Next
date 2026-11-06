import { buildOptions, getDefaultFetcher, unwrap, type Fetcher, type SpringPage } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import { mapContentTagRef, type ApiContentTagRef } from './content-tag-wire'
import type { AdminContentTagPage, ContentTagAliasResult, ContentTagRef } from '../model/content-tag'

/**
 * 后台标签治理（编辑及以上）。
 *
 *   GET    /api/admin/content/tags?keyword&page&size            -> Spring Page，按用量倒序
 *   GET    /api/admin/content/tags/{id}/aliases                 -> 并到它身上的别名
 *   PUT    /api/admin/content/tags/{id}/alias { canonicalTagId } 设为同义词：挂着它的作品当场改挂规范标签，不可撤回
 *   DELETE /api/admin/content/tags/{id}/alias                   取消同义词：以后不再替换，已改挂的作品不变
 */
const BASE_PATH = '/api/admin/content/tags'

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

export interface ContentTagAdminRequestOptions {
  apiBase?: string
  signal?: AbortSignal
  fetcher?: Fetcher
}

function tagPath(tagId: ApiId, suffix: string): string {
  return `${BASE_PATH}/${encodeURIComponent(normalizeId(tagId, 'tag id'))}/${suffix}`
}

/** page 从 1 开始；keyword 按名字模糊匹配（% 和 _ 按字面）。 */
export async function fetchAdminContentTags(
  request: { keyword?: string, page?: number, size?: number } = {},
  options: ContentTagAdminRequestOptions = {}
): Promise<AdminContentTagPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<SpringPage<ApiAdminContentTag>>(BASE_PATH, buildOptions({
      apiBase: options.apiBase, signal: options.signal,
      query: { keyword: request.keyword?.trim() || undefined, page: request.page, size: request.size }
    })),
    'api.admin.fetchAdminContentTags'
  )
  return {
    items: (page?.content ?? []).map(tag => ({
      ...mapContentTagRef(tag),
      usageCount: Math.max(0, Number(tag.usageCount) || 0),
      canonical: tag.canonical ? mapContentTagRef(tag.canonical) : null,
      aliasCount: Math.max(0, Number(tag.aliasCount) || 0)
    })),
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
  return {
    alias: mapContentTagRef(result.alias),
    canonical: mapContentTagRef(result.canonical),
    movedArticles: Math.max(0, Number(result.movedArticles) || 0)
  }
}

export async function removeContentTagAlias(tagId: ApiId, options: ContentTagAdminRequestOptions = {}): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<null>(tagPath(tagId, 'alias'), buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'DELETE' })),
    'api.admin.removeContentTagAlias'
  )
}
