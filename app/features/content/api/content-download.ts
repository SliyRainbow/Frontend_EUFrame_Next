import { buildOptions, getDefaultFetcher, unwrap, type ApiResult, type Fetcher } from '../../../services/http'

/** 后端 /download-url 返回的预签名下载授权：短时有效的直连 URL（带宽走对象存储，不经应用服务器）。 */
export interface DownloadGrant {
  url: string
  expiresAt: string
}

export interface FetchDownloadUrlOptions {
  articleId?: string
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

function isApiResult<T>(value: unknown): value is ApiResult<T> {
  return Boolean(value && typeof value === 'object' && 'code' in value && 'data' in value)
}

/**
 * 为单个媒体资产换取预签名下载 URL。后端在此处统一做登录校验 + 限流 + 鉴权 + 审计，
 * 因此下载必须逐个经此端点，而不能直接使用详情里的预览 URL。
 *
 * 注意：该端点与 access-url 一样**直接返回裸 { url, expiresAt }**（后端无全局 Result 信封）。
 * 这里先把裸载荷归一成 { code, data } 再交给 unwrap——好处是 4xx/5xx（401 未登录 / 429 限流）
 * 仍统一转成 ApiError 并触发全局 toast，而 2xx 正常取到 payload；将来若标准化为信封也兼容。
 */
export async function fetchDownloadUrl(
  assetId: string,
  options: FetchDownloadUrlOptions = {}
): Promise<DownloadGrant> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => (fetcher<DownloadGrant>(
      `/api/content/media-assets/${encodeURIComponent(assetId)}/download-url${options.articleId ? `?articleId=${encodeURIComponent(options.articleId)}` : ''}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })
    ) as Promise<unknown>).then((raw): ApiResult<DownloadGrant> =>
      isApiResult<DownloadGrant>(raw) ? raw : { code: 200, data: raw as DownloadGrant }
    ),
    'api.content.fetchDownloadUrl'
  )
}
