import type { MediaAssetAccess } from '../../media/model/asset'
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'

/** 后端 /grants 返回的预签名下载授权：短时有效的直连 URL（带宽走对象存储，不经应用服务器）。 */
export type DownloadGrant = MediaAssetAccess

export interface FetchDownloadUrlOptions {
  articleId?: string
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

export async function fetchDownloadUrl(
  assetId: string,
  options: FetchDownloadUrlOptions = {}
): Promise<DownloadGrant> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<DownloadGrant>(
      `/api/v1/media/${encodeURIComponent(assetId)}/grants`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST',
        body: { purpose: 'DOWNLOAD', ...(options.articleId ? { articleId: options.articleId } : {}) } })
    ),
    'api.content.fetchDownloadUrl'
  )
}
