/**
 * 内容分类目录（维度 + 子分类）的传输层。
 *
 * 放在 features/content 下：content 域的传输层只能有一个归属地，
 * 不要在 services/content 与 features/content 之间再拆一次。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'

export type ContentType = 'VIDEO' | 'MUSIC' | 'LITERATURE' | 'GAME' | 'GALLERY'
export type TaxonomySelectionMode = 'SINGLE' | 'MULTI'

export interface ContentTaxonomyTerm {
  id: string
  dimensionId: string
  key: string
  nameZh: string
  nameEn: string
  description: string | null
  parentId: string | null
  active: boolean
  position: number
}

export interface ContentTaxonomyDimension {
  id: string
  articleType: ContentType
  key: string
  nameZh: string
  nameEn: string
  description: string | null
  selectionMode: TaxonomySelectionMode
  active: boolean
  position: number
  terms: ContentTaxonomyTerm[]
}

export interface ContentTaxonomyCatalog {
  dimensions: ContentTaxonomyDimension[]
}

export interface ContentTaxonomyOptions {
  apiBase?: string
  signal?: AbortSignal
  fetcher?: Fetcher
  type?: ContentType
  activeOnly?: boolean
}

interface ApiTerm extends Omit<ContentTaxonomyTerm, 'id' | 'dimensionId' | 'parentId'> {
  id: string | number
  dimensionId: string | number
  parentId: string | number | null
}

interface ApiDimension extends Omit<ContentTaxonomyDimension, 'id' | 'terms'> {
  id: string | number
  terms: ApiTerm[]
}

function mapTerm(term: ApiTerm): ContentTaxonomyTerm {
  return {
    ...term,
    id: String(term.id),
    dimensionId: String(term.dimensionId),
    parentId: term.parentId == null ? null : String(term.parentId)
  }
}

function mapCatalog(value: ContentTaxonomyCatalog & { dimensions?: ApiDimension[] }): ContentTaxonomyCatalog {
  return {
    dimensions: (value.dimensions ?? []).map(dimension => ({
      ...dimension,
      id: String(dimension.id),
      terms: (dimension.terms ?? []).map(mapTerm)
    }))
  }
}

export async function fetchContentTaxonomy(options: ContentTaxonomyOptions = {}): Promise<ContentTaxonomyCatalog> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(() => fetcher<ContentTaxonomyCatalog>('/api/v1/content/taxonomy', buildOptions({
    apiBase: options.apiBase, signal: options.signal,
    query: { type: options.type, activeOnly: options.activeOnly ?? true }
  })), 'api.content.fetchContentTaxonomy')
  return mapCatalog(result as ContentTaxonomyCatalog & { dimensions?: ApiDimension[] })
}
