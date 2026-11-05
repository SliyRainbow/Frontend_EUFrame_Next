import { unwrap, type ApiResult } from '../../../services/http'
import { readBoundedResponse } from '../../../utils/response-body'
import type { LiteratureExportFormat } from '../model/content-download'

export interface LiteratureExportFile { blob: Blob, filename: string }
export interface LiteratureExportOptions { apiBase?: string, signal?: AbortSignal, fetcher?: typeof fetch }

export async function fetchLiteratureExport(articleId: string, format: LiteratureExportFormat, options: LiteratureExportOptions = {}): Promise<LiteratureExportFile> {
  const url = `${(options.apiBase ?? '').replace(/\/$/, '')}/api/content/articles/${encodeURIComponent(articleId)}/export?format=${format}`
  return unwrap(async (): Promise<ApiResult<LiteratureExportFile>> => {
    const response = await (options.fetcher ?? fetch)(url, { credentials: 'include', signal: options.signal, cache: 'no-store' })
    if (!response.ok) {
      const failure = await response.json().catch(() => null) as Partial<ApiResult<unknown>> | null
      throw Object.assign(new Error(failure?.message || 'download.ebook.failed'), {
        status: response.status, data: { ...failure, code: failure?.code ?? response.status, data: null }
      })
    }
    const bytes = await readBoundedResponse(response, 64 * 1024 * 1024, options.signal)
    const disposition = response.headers.get('content-disposition') ?? ''
    const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1]
    let filename = `book-${articleId}.${format.toLowerCase()}`
    if (encoded) {
      try { filename = decodeURIComponent(encoded).replace(/[\u0000-\u001f/\\]/g, '_') } catch { /* use the safe fallback */ }
    }
    return { code: 200, data: { filename, blob: new Blob([bytes.buffer as ArrayBuffer], { type: response.headers.get('content-type') ?? 'application/octet-stream' }) } }
  }, 'download.ebook.failed')
}
