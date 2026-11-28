import { requestNoContent, buildOptions, getDefaultFetcher, unwrap, type Fetcher, type SpringPage } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import type { DocumentCategory, DocumentCategoryWrite, DocumentDetail, DocumentSummary, DocumentWrite } from '../model/documentation'

export interface DocumentationRequestOptions { apiBase?: string; signal?: AbortSignal; fetcher?: Fetcher }
type ApiCategory = Omit<DocumentCategory, 'id'> & { id: ApiId }
type ApiSummary = Omit<DocumentSummary, 'id' | 'categoryId'> & { id: ApiId; categoryId: ApiId }
type ApiDetail = ApiSummary & Pick<DocumentDetail, 'bodyHtml' | 'publishedAt'>
const publicPath = '/api/v1/content/documents'
const adminPath = '/api/v1/admin/content/documents'
const category = (value: ApiCategory): DocumentCategory => ({ ...value, id: normalizeId(value.id) })
const summary = <T extends ApiSummary>(value: T) => ({ ...value, id: normalizeId(value.id), categoryId: normalizeId(value.categoryId) })

async function request<T>(path: string, options: DocumentationRequestOptions, method = 'GET', body?: unknown, query?: Record<string, string | number | undefined>) {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(() => fetcher<T>(path, buildOptions({ apiBase: options.apiBase, signal: options.signal, method, body, query })), 'documentation.requestFailed')
}

export async function fetchDocumentCategories(options: DocumentationRequestOptions = {}): Promise<DocumentCategory[]> {
  return (await request<ApiCategory[]>(`${publicPath}/categories`, options)).map(category)
}

export async function fetchDocuments(query: { keyword?: string; categoryId?: string; page?: number; size?: number } = {}, options: DocumentationRequestOptions = {}, admin = false): Promise<SpringPage<DocumentSummary>> {
  const page = await request<SpringPage<ApiSummary>>(admin ? adminPath : publicPath, options, 'GET', undefined, query)
  return { ...page, content: page.content.map(summary) }
}

export async function fetchDocument(slug: string, options: DocumentationRequestOptions = {}): Promise<DocumentDetail> {
  return summary(await request<ApiDetail>(`${publicPath}/${encodeURIComponent(slug)}`, options))
}

export async function fetchDocumentForEdit(id: string, options: DocumentationRequestOptions = {}): Promise<DocumentDetail> {
  return summary(await request<ApiDetail>(`${adminPath}/${encodeURIComponent(id)}`, options))
}

export async function saveDocument(id: string | null, value: DocumentWrite, options: DocumentationRequestOptions = {}): Promise<DocumentDetail> {
  return summary(await request<ApiDetail>(id ? `${adminPath}/${encodeURIComponent(id)}` : adminPath, options, id ? 'PUT' : 'POST', value))
}

export function deleteDocument(id: string, version: number, options: DocumentationRequestOptions = {}) {
  return requestNoContent(
    `${adminPath}/${encodeURIComponent(id)}`,
    { ...options, method: 'DELETE', query: { version } },
    'documentation.requestFailed'
  )
}

export async function saveDocumentCategory(id: string | null, value: DocumentCategoryWrite, options: DocumentationRequestOptions = {}): Promise<DocumentCategory> {
  return category(await request<ApiCategory>(id ? `${adminPath}/categories/${encodeURIComponent(id)}` : `${adminPath}/categories`, options, id ? 'PUT' : 'POST', value))
}

export function deleteDocumentCategory(id: string, version: number, options: DocumentationRequestOptions = {}) {
  return requestNoContent(
    `${adminPath}/categories/${encodeURIComponent(id)}`,
    { ...options, method: 'DELETE', query: { version } },
    'documentation.requestFailed'
  )
}

export function resolveDocumentRoute(path: string, options: DocumentationRequestOptions = {}) {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(() => fetcher<string | null>(`${publicPath}/resolve`, buildOptions({ apiBase: options.apiBase, signal: options.signal, query: { path } })), 'documentation.requestFailed', { silent: true })
}
