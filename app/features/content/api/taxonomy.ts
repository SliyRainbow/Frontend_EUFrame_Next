/**
 * 内容分类目录传输层：每个子分类直接归属五大内容主分区（`articleType`），通过可选 `parentId` 构成最多两级子分类树。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'

export type ContentType = 'VIDEO' | 'MUSIC' | 'LITERATURE' | 'GAME' | 'GALLERY'

export interface ContentTaxonomyTerm {
  id: string
  articleType: ContentType
  key: string
  nameZh: string
  nameEn: string
  description: string | null
  icon?: string | null
  parentId: string | null
  active: boolean
  position: number
}

export interface ContentTaxonomyCatalog {
  terms: ContentTaxonomyTerm[]
}

export interface ContentTaxonomyOptions {
  apiBase?: string
  signal?: AbortSignal
  fetcher?: Fetcher
  type?: ContentType
  activeOnly?: boolean
}

export interface ApiTaxonomyTerm extends Omit<ContentTaxonomyTerm, 'id' | 'parentId'> {
  id: string | number
  parentId: string | number | null
}

export function mapTaxonomyTerm(term: ApiTaxonomyTerm): ContentTaxonomyTerm {
  return {
    ...term,
    id: String(term.id),
    parentId: term.parentId == null ? null : String(term.parentId)
  }
}

export function mapTaxonomyCatalog(value: { terms?: ApiTaxonomyTerm[] } | null | undefined): ContentTaxonomyCatalog {
  return {
    terms: (value?.terms ?? []).map(mapTaxonomyTerm)
  }
}

export async function fetchContentTaxonomy(options: ContentTaxonomyOptions = {}): Promise<ContentTaxonomyCatalog> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(() => fetcher<{ terms?: ApiTaxonomyTerm[] }>('/api/v1/content/taxonomy', buildOptions({
    apiBase: options.apiBase,
    signal: options.signal,
    query: { type: options.type, activeOnly: options.activeOnly ?? true }
  })), 'api.content.fetchContentTaxonomy')
  return mapTaxonomyCatalog(result)
}
