import { unwrap, type ApiData } from '../../../services/http'
import { decodeTransportText } from '../../../utils/html-escape'
import type { VideoDanmakuDTO } from '../model/video-detail'

export interface ApiVideoEpisodeDanmaku {
  messageId: string
  episodeId: string | number
  userId: string | number | null
  text: string
  time: number
  color: string
  mode: number
}

export interface ApiVideoEpisodeDanmakuPage {
  items: ApiVideoEpisodeDanmaku[]
  nextCursor: string | null
  hasMore: boolean
}

export interface VideoEpisodeDanmakuPage {
  items: VideoDanmakuDTO[]
  nextCursor: string | null
  hasMore: boolean
}

const HISTORY_PAGE_SIZE = 500
const MAX_HISTORY_ITEMS = 10_000

export interface VideoEpisodeDanmakuFetchOptions {
  baseURL?: string
  signal?: AbortSignal
  cursor?: string
  limit?: number
  fromMs?: number
  toMs?: number
  fetcher?: <T>(url: string, options?: {
    baseURL?: string
    signal?: AbortSignal
    credentials?: 'include'
    query?: Record<string, string | number | boolean | undefined>
  }) => Promise<ApiData<T>>
}

export function mapApiVideoEpisodeDanmaku(item: ApiVideoEpisodeDanmaku): VideoDanmakuDTO {
  return {
    text: typeof item.text === 'string' ? decodeTransportText(item.text) : '',
    time: typeof item.time === 'number' && Number.isFinite(item.time) ? Math.max(0, item.time) : 0,
    color: /^#[0-9A-Fa-f]{6}$/.test(item.color) ? item.color.toUpperCase() : '#FFFFFF',
    mode: item.mode === 1 ? 1 : item.mode === 2 ? 2 : 0
  }
}

export async function fetchVideoEpisodeDanmaku(
  episodeId: string,
  options: VideoEpisodeDanmakuFetchOptions = {}
): Promise<VideoDanmakuDTO[]> {
  const items: VideoDanmakuDTO[] = []
  let cursor: string | undefined
  const seen = new Set<string>()

  do {
    const page = await fetchVideoEpisodeDanmakuPage(episodeId, {
      ...options,
      cursor,
      limit: HISTORY_PAGE_SIZE
    })
    items.push(...page.items)
    if (!page.hasMore || !page.nextCursor || items.length >= MAX_HISTORY_ITEMS) break
    if (seen.has(page.nextCursor)) throw new Error('Danmaku pagination did not advance')
    seen.add(page.nextCursor)
    cursor = page.nextCursor
  } while (items.length < MAX_HISTORY_ITEMS)

  return items.slice(0, MAX_HISTORY_ITEMS)
}

export async function fetchVideoEpisodeDanmakuPage(
  episodeId: string,
  options: VideoEpisodeDanmakuFetchOptions = {}
): Promise<VideoEpisodeDanmakuPage> {
  const fetcher = options.fetcher ?? (globalThis as { $fetch?: VideoEpisodeDanmakuFetchOptions['fetcher'] }).$fetch
  if (!fetcher) throw new Error('Nuxt $fetch is not available')
  const payload = await unwrap(() => fetcher<ApiVideoEpisodeDanmakuPage>(
    `/api/v1/content/videos/episodes/${encodeURIComponent(episodeId)}/danmaku`,
    {
      ...(options.baseURL ? { baseURL: options.baseURL } : {}),
      ...(options.signal ? { signal: options.signal } : {}),
      query: {
        limit: Math.max(1, Math.min(options.limit ?? HISTORY_PAGE_SIZE, HISTORY_PAGE_SIZE)),
        ...(options.fromMs !== undefined ? { fromMs: options.fromMs } : {}),
        ...(options.toMs !== undefined ? { toMs: options.toMs } : {}),
        ...(options.cursor ? { cursor: options.cursor } : {})
      },
      credentials: 'include'
    }
  ), 'api.content.fetchVideoEpisodeDanmakuPage')
  const items = Array.isArray(payload?.items) ? payload.items : []
  return {
    items: items.map(mapApiVideoEpisodeDanmaku),
    nextCursor: typeof payload?.nextCursor === 'string' && payload.nextCursor.length > 0
      ? payload.nextCursor
      : null,
    hasMore: payload?.hasMore === true
  }
}
