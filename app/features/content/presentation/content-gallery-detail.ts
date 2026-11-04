import type { ContentArticleDetail } from '../model/content-article'
import type { GalleryDetailDTO, GalleryImageView } from '../model/gallery-detail'
import { buildContentActions, formatContentCount, formatContentDate, mapContentAuthor } from './content-detail-presentation'
import { buildDownloadManifest } from './content-download-manifest'
import { stripLegacyHiddenContentMarkers } from './legacy-shortcodes'

/**
 * Structured gallery images are the canonical display source. Remove duplicated imported body images only when they exist;
 * legacy hidden-content shortcode markers are always noise in a description.
 */
export function normalizeLegacyGalleryBody(html: string, hasStructuredImages: boolean): string {
  const withoutMarkers = stripLegacyHiddenContentMarkers(html)
  if (!hasStructuredImages) return withoutMarkers
  return withoutMarkers
    .replace(/<p\b[^>]*>\s*<img\b[^>]*>\s*<\/p>/gi, '')
    .replace(/<img\b[^>]*>/gi, '')
    .replace(/<p\b[^>]*>(?:\s|&nbsp;|&#160;)*<\/p>/gi, '')
    .trim()
}

/** 图集图片的展示视图：作品页与审核台共用。修订稿里新加的图片还没有 id，按位置给一个临时的 */
export function mapGalleryImages(article: ContentArticleDetail): GalleryImageView[] {
  if (article.content.kind !== 'GALLERY') return []
  return article.content.images.map(image => ({
    id: image.id || `new:${image.position}`, position: image.position, title: image.title, caption: image.caption,
    altText: image.altText || image.title || article.title, sourceUrl: image.source.url,
    thumbnailUrl: image.thumbnail?.url ?? image.source.url, width: image.source.width, height: image.source.height
  }))
}

export function mapContentArticleToGalleryDetail(article: ContentArticleDetail): GalleryDetailDTO {
  if (article.type !== 'GALLERY' || article.content.kind !== 'GALLERY') throw new Error('内容不是图集作品')
  const images = mapGalleryImages(article)
  if (!images.length && article.cover?.url) {
    images.push({
      id: `cover:${article.cover.id}`, position: 0, title: '', caption: '', altText: article.title,
      sourceUrl: article.cover.url, thumbnailUrl: article.cover.url, width: article.cover.width, height: article.cover.height
    })
  }
  const downloadGroups = buildDownloadManifest(article)
  return {
    id: article.id, type: 'GALLERY', title: article.title, summary: article.summary, bodyHtml: normalizeLegacyGalleryBody(article.bodyHtml, article.content.images.length > 0),
    publishedAt: formatContentDate(article.publishedAt),
    views: formatContentCount(article.stats.views), likes: formatContentCount(article.stats.likes),
    commentCount: Math.max(0, article.stats.comments), liked: false, collected: false, tags: [...article.tags],
    coverUrl: article.cover?.url ?? images[0]?.sourceUrl ?? '', layoutStyle: article.content.layoutStyle, images,
    author: mapContentAuthor(article), actions: buildContentActions(article, downloadGroups.length > 0), comments: [], recommendations: [], downloadGroups
  }
}
