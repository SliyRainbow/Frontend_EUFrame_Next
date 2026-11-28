/**
 * 读者读一章小说。
 *
 * 后端契约（euframe-content LiteratureChapterController）：
 *   GET /api/v1/content/articles/{articleId}/chapters/{chapterId}  读一章（公开；分级不足 403 + content.rating_restricted）
 *
 * 章节随作品一起保存、提交、审核，写入走作品接口（content-authoring）；作者编辑时按章加载正文也在那里。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import type { ReadableLiteratureChapter } from '../model/literature-chapter'

export interface LiteratureChapterApiOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

interface ApiReadableChapter {
  id: ApiId
  articleId: ApiId
  position: number
  title: string
  bodyHtml: string
  wordCount: number
  publishedAt: string | null
  updatedAt: string
  previousChapterId: ApiId | null
  nextChapterId: ApiId | null
}

function optionalId(value: ApiId | null, field: string): string | null {
  return value == null ? null : normalizeId(value, field)
}

export async function fetchReadableLiteratureChapter(
  articleId: string, chapterId: string, options: LiteratureChapterApiOptions = {}
): Promise<ReadableLiteratureChapter> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const path = `/api/v1/content/articles/${encodeURIComponent(normalizeId(articleId, 'article id'))}`
    + `/chapters/${encodeURIComponent(normalizeId(chapterId, 'chapter id'))}`
  const payload = await unwrap(() => fetcher<ApiReadableChapter>(path, buildOptions({
    apiBase: options.apiBase, signal: options.signal
  })), 'api.content.fetchReadableLiteratureChapter')
  return {
    ...payload,
    id: normalizeId(payload.id, 'chapter id'),
    articleId: normalizeId(payload.articleId, 'article id'),
    publishedAt: payload.publishedAt ?? null,
    previousChapterId: optionalId(payload.previousChapterId, 'previous chapter id'),
    nextChapterId: optionalId(payload.nextChapterId, 'next chapter id')
  }
}
