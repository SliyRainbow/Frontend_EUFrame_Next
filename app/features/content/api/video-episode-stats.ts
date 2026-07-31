import { unwrap, type ApiResult } from '../../../services/http'
import type { VideoSocketStats } from '../realtime/video-socket'

export interface VideoEpisodeStatsFetchOptions {
  baseURL?: string
  fetcher?: <T>(url: string, options?: { baseURL?: string; credentials?: 'include' }) => Promise<ApiResult<T>>
}

export async function fetchVideoEpisodeWatching(
  episodeId: string,
  options: VideoEpisodeStatsFetchOptions = {}
): Promise<VideoSocketStats> {
  const fetcher = options.fetcher ?? (globalThis as { $fetch?: VideoEpisodeStatsFetchOptions['fetcher'] }).$fetch
  if (!fetcher) throw new Error('Nuxt $fetch is not available')
  const payload = await unwrap(fetcher<{ watching?: number }>(
    `/api/content/video-episodes/${encodeURIComponent(episodeId)}/watching`,
    {
      ...(options.baseURL ? { baseURL: options.baseURL } : {}),
      credentials: 'include'
    }
  ), 'Failed to load the current viewer count')
  const watching = typeof payload?.watching === 'number' && Number.isFinite(payload.watching)
    ? Math.max(0, Math.floor(payload.watching))
    : 0
  return { watching }
}
