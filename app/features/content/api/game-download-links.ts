import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'

/** 网盘链接的完整地址与提取码：只由这个接口发放（登录 + 下载限流），公开详情里没有 */
export interface RevealedGameDownloadLink {
  url: string
  extractionCode: string
}

export interface RevealGameDownloadLinkOptions {
  apiBase?: string
  fetcher?: Fetcher
}

export async function revealGameDownloadLink(
  linkId: string,
  options: RevealGameDownloadLinkOptions = {}
): Promise<RevealedGameDownloadLink> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const link = await unwrap(
    () => fetcher<{ url: string, extractionCode: string | null }>(
      `/api/content/game-download-links/${encodeURIComponent(linkId)}`,
      buildOptions({ apiBase: options.apiBase })
    ),
    'api.content.revealGameDownloadLink'
  )
  return { url: link.url, extractionCode: link.extractionCode ?? '' }
}
