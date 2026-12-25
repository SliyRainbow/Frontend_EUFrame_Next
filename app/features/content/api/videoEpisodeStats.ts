import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import type { VideoEpisodeWatching } from '../model/videoEpisodeStats'

export interface VideoEpisodeStatsFetchOptions {
  baseURL?: string
  signal?: AbortSignal
  fetcher?: Fetcher
}

/**
 * 拉取视频分集当前在看人数快照。
 *
 * 该快照作为实时订阅建立后的补充数据，失败不影响播放与实时推送，故以静默模式解包。
 */
export async function fetchVideoEpisodeWatching(
  episodeId: string,
  options: VideoEpisodeStatsFetchOptions = {}
): Promise<VideoEpisodeWatching> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const payload = await unwrap(() => fetcher<{ watching?: number }>(
    `/api/v1/content/videos/episodes/${encodeURIComponent(episodeId)}/watching`,
    buildOptions({
      apiBase: options.baseURL,
      signal: options.signal
    })
  ), 'api.content.fetchVideoEpisodeWatching', { silent: true })
  const watching = typeof payload?.watching === 'number' && Number.isFinite(payload.watching)
    ? Math.max(0, Math.floor(payload.watching))
    : 0
  return { watching }
}
