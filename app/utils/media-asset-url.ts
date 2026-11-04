/**
 * 站内媒体资产的地址。所有上传（作品素材、头像、配图……）都落成媒体资产，页面与业务字段里只放这个地址：
 * 它不带存储商与域名，每次由内容端点鉴权，再决定从哪交付。
 */
export function mediaAssetContentUrl(assetId: string | number): string {
  return `/api/content/media-assets/${encodeURIComponent(String(assetId))}/content`
}
