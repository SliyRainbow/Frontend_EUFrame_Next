import { buildOptions, getDefaultFetcher, unwrap, type ApiRequestOptions } from '../../../services/http'
import { normalizeId } from '../../../utils/id'
import type { ForumSubject } from '../model/forum-subject'

export async function fetchForumSubjects(query = '', options: ApiRequestOptions = {}): Promise<ForumSubject[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const rows = await unwrap(() => fetcher<ForumSubject[]>('/api/v1/forum/subjects', buildOptions({
    apiBase: options.apiBase, signal: options.signal, query: { query: query.trim() || undefined, size: 8 }
  })), 'forum.subject.loadFailed')
  return rows.map(row => ({ ...row, id: normalizeId(row.id) }))
}

export async function fetchForumSubject(id: string, options: ApiRequestOptions = {}): Promise<ForumSubject> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const row = await unwrap(() => fetcher<ForumSubject>(`/api/v1/forum/subjects/${encodeURIComponent(normalizeId(id))}`, buildOptions({
    apiBase: options.apiBase, signal: options.signal
  })), 'forum.subject.loadFailed')
  return { ...row, id: normalizeId(row.id) }
}
