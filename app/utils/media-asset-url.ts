/**
 * 站内媒体资产的地址。所有上传（作品素材、头像、配图……）都落成媒体资产，页面与业务字段里只放这个地址：
 * 它不带存储商与域名，每次由内容端点鉴权，再决定从哪交付。
 */
const SITE_MEDIA_ASSET_PATTERN = /^\/api\/content\/media-assets\/([1-9][0-9]{0,18})\/content$/

export function mediaAssetContentUrl(assetId: string | number): string {
  return `/api/content/media-assets/${encodeURIComponent(String(assetId))}/content`
}

/** 从站内媒体资产内容路径中提取资产 ID；非站内资产地址返回 null。 */
export function extractMediaAssetId(url: string | null | undefined): string | null {
  if (!url) return null
  const match = SITE_MEDIA_ASSET_PATTERN.exec(url.trim())
  return match?.[1] ?? null
}
