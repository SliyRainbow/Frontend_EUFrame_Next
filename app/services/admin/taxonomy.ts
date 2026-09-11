import { buildOptions, getDefaultFetcher, unwrap } from '../http'
import type { AdminServiceOptions } from './types'
import {
  fetchContentTaxonomy,
  type ContentTaxonomyCatalog,
  type ContentTaxonomyDimension,
  type ContentTaxonomyTerm,
  type ContentType,
  type TaxonomySelectionMode
} from '../content/taxonomy'

export interface AdminTaxonomyDimensionPayload {
  key: string
  nameZh: string
  nameEn: string
  description?: string | null
  selectionMode: TaxonomySelectionMode
  active: boolean
  position: number
}

export interface AdminTaxonomyTermPayload {
  key: string
  nameZh: string
  nameEn: string
  description?: string | null
  parentId?: string | null
  active: boolean
  position: number
}

function apiOptions(options: AdminServiceOptions) {
  return { apiBase: options.apiBase, fetcher: options.fetcher }
}

export async function fetchAdminTaxonomy(
  type?: ContentType,
  options: AdminServiceOptions = {}
): Promise<ContentTaxonomyCatalog> {
  return fetchContentTaxonomy({ ...apiOptions(options), type, activeOnly: false })
}

export async function createAdminTaxonomyDimension(
  type: ContentType,
  payload: AdminTaxonomyDimensionPayload,
  options: AdminServiceOptions = {}
): Promise<ContentTaxonomyDimension> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(fetcher<ContentTaxonomyDimension>(
    `/api/admin/content/taxonomy/dimensions?type=${encodeURIComponent(type)}`,
    buildOptions({ ...apiOptions(options), method: 'POST', body: payload })
  ), '分类维度创建失败')
}

export async function updateAdminTaxonomyDimension(
  id: string,
  payload: AdminTaxonomyDimensionPayload,
  options: AdminServiceOptions = {}
): Promise<ContentTaxonomyDimension> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(fetcher<ContentTaxonomyDimension>(
    `/api/admin/content/taxonomy/dimensions/${encodeURIComponent(id)}`,
    buildOptions({ ...apiOptions(options), method: 'PUT', body: payload })
  ), '分类维度保存失败')
}

export async function createAdminTaxonomyTerm(
  dimensionId: string,
  payload: AdminTaxonomyTermPayload,
  options: AdminServiceOptions = {}
): Promise<ContentTaxonomyTerm> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(fetcher<ContentTaxonomyTerm>(
    `/api/admin/content/taxonomy/dimensions/${encodeURIComponent(dimensionId)}/terms`,
    buildOptions({ ...apiOptions(options), method: 'POST', body: payload })
  ), '子分类创建失败')
}

export async function updateAdminTaxonomyTerm(
  id: string,
  payload: AdminTaxonomyTermPayload,
  options: AdminServiceOptions = {}
): Promise<ContentTaxonomyTerm> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(fetcher<ContentTaxonomyTerm>(
    `/api/admin/content/taxonomy/terms/${encodeURIComponent(id)}`,
    buildOptions({ ...apiOptions(options), method: 'PUT', body: payload })
  ), '子分类保存失败')
}
