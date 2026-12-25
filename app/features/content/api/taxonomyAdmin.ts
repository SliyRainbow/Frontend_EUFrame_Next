import { buildOptions, getDefaultFetcher, requestNoContent, unwrap, type ApiRequestOptions } from '../../../services/http'
import {
  mapTaxonomyCatalog,
  mapTaxonomyTerm,
  type ApiTaxonomyTerm,
  type ContentTaxonomyCatalog,
  type ContentTaxonomyTerm,
  type ContentType
} from './taxonomy'

export interface AdminTaxonomyTermPayload {
  key: string
  nameZh: string
  nameEn: string
  description?: string | null
  icon?: string | null
  parentId?: string | null
  active: boolean
  position: number
}

function apiOptions(options: ApiRequestOptions) {
  return { apiBase: options.apiBase, fetcher: options.fetcher, signal: options.signal }
}

export async function fetchAdminTaxonomy(
  type?: ContentType,
  options: ApiRequestOptions = {}
): Promise<ContentTaxonomyCatalog> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(() => fetcher<{ terms?: ApiTaxonomyTerm[] }>(
    '/api/v1/admin/content/taxonomy',
    buildOptions({ ...apiOptions(options), query: { type } })
  ), 'api.admin.fetchAdminTaxonomy')
  return mapTaxonomyCatalog(result)
}

export async function createAdminTaxonomyTerm(
  type: ContentType,
  payload: AdminTaxonomyTermPayload,
  options: ApiRequestOptions = {}
): Promise<ContentTaxonomyTerm> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const created = await unwrap(() => fetcher<ApiTaxonomyTerm>(
    `/api/v1/admin/content/taxonomy/terms?type=${encodeURIComponent(type)}`,
    buildOptions({ ...apiOptions(options), method: 'POST', body: payload })
  ), 'api.admin.createAdminTaxonomyTerm')
  return mapTaxonomyTerm(created)
}

export async function updateAdminTaxonomyTerm(
  id: string,
  payload: AdminTaxonomyTermPayload,
  options: ApiRequestOptions = {}
): Promise<ContentTaxonomyTerm> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const updated = await unwrap(() => fetcher<ApiTaxonomyTerm>(
    `/api/v1/admin/content/taxonomy/terms/${encodeURIComponent(id)}`,
    buildOptions({ ...apiOptions(options), method: 'PUT', body: payload })
  ), 'api.admin.updateAdminTaxonomyTerm')
  return mapTaxonomyTerm(updated)
}

export async function deleteAdminTaxonomyTerm(
  id: string,
  options: ApiRequestOptions = {}
): Promise<void> {
  await requestNoContent(
    `/api/v1/admin/content/taxonomy/terms/${encodeURIComponent(id)}`,
    { ...apiOptions(options), method: 'DELETE' },
    'api.admin.deleteAdminTaxonomyTerm'
  )
}
