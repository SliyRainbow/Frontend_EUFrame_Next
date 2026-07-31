import { unwrap, type ApiResult } from '../../../services/http'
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

export interface VideoEpisodeDanmakuFetchOptions {
  baseURL?: string
  signal?: AbortSignal
  fetcher?: <T>(url: string, options?: { baseURL?: string; signal?: AbortSignal; credentials?: 'include' }) => Promise<ApiResult<T>>
}

export function mapApiVideoEpisodeDanmaku(item: ApiVideoEpisodeDanmaku): VideoDanmakuDTO {
  return {
    text: typeof item.text === 'string' ? item.text : '',
    time: typeof item.time === 'number' && Number.isFinite(item.time) ? Math.max(0, item.time) : 0,
    color: /^#[0-9A-Fa-f]{6}$/.test(item.color) ? item.color.toUpperCase() : '#FFFFFF',
    mode: item.mode === 1 ? 1 : item.mode === 2 ? 2 : 0
  }
}

export async function fetchVideoEpisodeDanmaku(
  episodeId: string,
  options: VideoEpisodeDanmakuFetchOptions = {}
): Promise<VideoDanmakuDTO[]> {
  const fetcher = options.fetcher ?? (globalThis as { $fetch?: VideoEpisodeDanmakuFetchOptions['fetcher'] }).$fetch
  if (!fetcher) throw new Error('Nuxt $fetch is not available')
  const payload = await unwrap(fetcher<ApiVideoEpisodeDanmaku[]>(
    `/api/content/video-episodes/${encodeURIComponent(episodeId)}/danmaku`,
    {
      ...(options.baseURL ? { baseURL: options.baseURL } : {}),
      ...(options.signal ? { signal: options.signal } : {}),
      credentials: 'include'
    }
  ), '弹幕加载失败')
  return (payload ?? []).map(mapApiVideoEpisodeDanmaku)
}
