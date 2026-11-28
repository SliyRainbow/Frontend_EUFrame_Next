import { executeRequest, type ApiProblem } from '../../../services/http'
import { readBoundedResponse } from '../../../utils/response-body'
import type { LiteratureExportFormat } from '../model/content-download'

export interface LiteratureExportFile { blob: Blob, filename: string }
export interface LiteratureExportOptions { apiBase?: string, signal?: AbortSignal, fetcher?: typeof fetch }

export async function fetchLiteratureExport(articleId: string, format: LiteratureExportFormat, options: LiteratureExportOptions = {}): Promise<LiteratureExportFile> {
  const url = `${(options.apiBase ?? '').replace(/\/$/, '')}/api/v1/content/articles/${encodeURIComponent(articleId)}/export?format=${format}`
  return executeRequest(async (): Promise<LiteratureExportFile> => {
    const response = await (options.fetcher ?? fetch)(url, { credentials: 'include', signal: options.signal, cache: 'no-store' })
    if (!response.ok) {
      const failure = await response.json().catch(() => null) as Partial<ApiProblem> | null
      throw Object.assign(new Error(failure?.detail || 'download.ebook.failed'), {
        status: response.status, data: failure
      })
    }
    const bytes = await readBoundedResponse(response, 64 * 1024 * 1024, options.signal)
    const disposition = response.headers.get('content-disposition') ?? ''
    const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1]
    let filename = `book-${articleId}.${format.toLowerCase()}`
    if (encoded) {
      try { filename = decodeURIComponent(encoded).replace(/[\u0000-\u001f/\\]/g, '_') } catch { /* use the safe fallback */ }
    }
    return { filename, blob: new Blob([bytes.buffer as ArrayBuffer], { type: response.headers.get('content-type') ?? 'application/octet-stream' }) }
  }, 'download.ebook.failed')
}
