/**
 * 登录用户的小说阅读进度同步接口。
 *
 * 后端契约（euframe-content LiteratureReadingProgressController）：
 *   GET /api/v1/content/articles/{articleId}/reading/progress  读取当前用户的作品阅读进度（无记录或章节已删时 data 为 null）
 *   PUT /api/v1/content/articles/{articleId}/reading/progress  写入/覆盖阅读进度（last-write-wins via updatedAt）
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import { clampScrollRatio } from '../model/literatureReaderPreferences'

export interface LiteratureReadingProgressApiOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

export interface LiteratureReadingProgressDTO {
  articleId: string
  chapterId: string
  scrollRatio: number
  updatedAt: string
}

export interface SaveLiteratureReadingProgressRequest {
  chapterId: ApiId
  scrollRatio: number
  updatedAt?: string | number
}

interface ApiLiteratureReadingProgress {
  articleId: ApiId
  chapterId: ApiId
  scrollRatio: number
  updatedAt: string
}

function progressPath(articleId: ApiId): string {
  return `/api/v1/content/articles/${encodeURIComponent(normalizeId(articleId, 'article id'))}/reading/progress`
}

function mapProgressDto(payload: ApiLiteratureReadingProgress): LiteratureReadingProgressDTO {
  return {
    articleId: normalizeId(payload.articleId, 'article id'),
    chapterId: normalizeId(payload.chapterId, 'chapter id'),
    scrollRatio: clampScrollRatio(payload.scrollRatio),
    updatedAt: typeof payload.updatedAt === 'string' ? payload.updatedAt : ''
  }
}

function formatUpdatedAt(value: string | number | undefined): string | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? new Date(value).toISOString() : undefined
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed || undefined
  }
  return undefined
}

export async function fetchLiteratureReadingProgress(
  articleId: ApiId,
  options: LiteratureReadingProgressApiOptions = {}
): Promise<LiteratureReadingProgressDTO | null> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const payload = await unwrap(
    () => fetcher<ApiLiteratureReadingProgress | null>(progressPath(articleId), buildOptions({
      apiBase: options.apiBase,
      signal: options.signal
    })),
    'api.content.fetchLiteratureReadingProgress',
    { silent: true }
  )
  return payload ? mapProgressDto(payload) : null
}

export async function saveLiteratureReadingProgress(
  articleId: ApiId,
  request: SaveLiteratureReadingProgressRequest,
  options: LiteratureReadingProgressApiOptions = {}
): Promise<LiteratureReadingProgressDTO> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const updatedAt = formatUpdatedAt(request.updatedAt)
  const body: { chapterId: string, scrollRatio: number, updatedAt?: string } = {
    chapterId: normalizeId(request.chapterId, 'chapter id'),
    scrollRatio: clampScrollRatio(request.scrollRatio),
    ...(updatedAt ? { updatedAt } : {})
  }
  const payload = await unwrap(
    () => fetcher<ApiLiteratureReadingProgress>(progressPath(articleId), buildOptions({
      apiBase: options.apiBase,
      method: 'PUT',
      body,
      signal: options.signal
    })),
    'api.content.saveLiteratureReadingProgress',
    { silent: true }
  )
  return mapProgressDto(payload)
}
