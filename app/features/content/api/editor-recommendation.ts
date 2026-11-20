import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'

export interface EditorRecommendation {
  articleId: string
  text: string
  version: number
}

interface Options { apiBase?: string; signal?: AbortSignal; fetcher?: Fetcher }

async function request(id: string, options: Options, value?: { text: string; version: number }): Promise<EditorRecommendation> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(() => fetcher<Omit<EditorRecommendation, 'articleId'> & { articleId: ApiId }>(
    `/api/admin/content/${encodeURIComponent(normalizeId(id, 'content id'))}/editor-recommendation`,
    buildOptions({ apiBase: options.apiBase, signal: options.signal, method: value ? 'PUT' : 'GET', body: value })
  ), value ? 'api.admin.saveEditorRecommendation' : 'api.admin.fetchEditorRecommendation')
  return { ...result, articleId: normalizeId(result.articleId), text: result.text ?? '' }
}

export const fetchEditorRecommendation = (id: string, options: Options = {}) => request(id, options)
export const saveEditorRecommendation = (id: string, value: { text: string; version: number }, options: Options = {}) => request(id, options, value)
