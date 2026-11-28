import { unwrap, type ApiData } from '../../../services/http'
import type { VideoEpisodeWatching } from '../model/video-episode-stats'

export interface VideoEpisodeStatsFetchOptions {
  baseURL?: string
  fetcher?: <T>(url: string, options?: { baseURL?: string; credentials?: 'include' }) => Promise<ApiData<T>>
}

export async function fetchVideoEpisodeWatching(
  episodeId: string,
  options: VideoEpisodeStatsFetchOptions = {}
): Promise<VideoEpisodeWatching> {
  const fetcher = options.fetcher ?? (globalThis as { $fetch?: VideoEpisodeStatsFetchOptions['fetcher'] }).$fetch
  if (!fetcher) throw new Error('Nuxt $fetch is not available')
  const payload = await unwrap(() => fetcher<{ watching?: number }>(
    `/api/v1/content/videos/episodes/${encodeURIComponent(episodeId)}/watching`,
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
