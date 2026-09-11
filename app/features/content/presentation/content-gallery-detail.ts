import type { ContentArticleDetail } from '../model/content-article'
import type { GalleryDetailDTO } from '../model/gallery-detail'
import { buildContentActions, formatContentCount, formatContentDate, mapContentAuthor } from './content-detail-presentation'
import { buildDownloadManifest } from './content-download-manifest'

/** Structured gallery images are the canonical display source. Remove duplicated imported body images only when they exist. */
export function normalizeLegacyGalleryBody(html: string, hasStructuredImages: boolean): string {
  if (!hasStructuredImages) return html
  return html
    .replace(/<p\b[^>]*>\s*<img\b[^>]*>\s*<\/p>/gi, '')
    .replace(/<img\b[^>]*>/gi, '')
    .replace(/<p\b[^>]*>(?:\s|&nbsp;|&#160;)*<\/p>/gi, '')
    .trim()
}

export function mapContentArticleToGalleryDetail(article: ContentArticleDetail): GalleryDetailDTO {
  if (article.type !== 'GALLERY' || article.content.kind !== 'GALLERY') throw new Error('内容不是图集作品')
  const images = article.content.images.map(image => ({
    id: image.id, position: image.position, title: image.title, caption: image.caption,
    altText: image.altText || image.title || article.title, sourceUrl: image.source.url,
    thumbnailUrl: image.thumbnail?.url ?? image.source.url, width: image.source.width, height: image.source.height
  }))
  if (!images.length && article.cover?.url) {
    images.push({
      id: `cover:${article.cover.id}`, position: 0, title: '', caption: '', altText: article.title,
      sourceUrl: article.cover.url, thumbnailUrl: article.cover.url, width: article.cover.width, height: article.cover.height
    })
  }
  const downloadGroups = buildDownloadManifest(article)
  return {
    id: article.id, type: 'GALLERY', title: article.title, summary: article.summary, bodyHtml: normalizeLegacyGalleryBody(article.bodyHtml, article.content.images.length > 0),
    publishedAt: formatContentDate(article.publishedAt), updatedAt: formatContentDate(article.updatedAt),
    views: formatContentCount(article.stats.views), likes: formatContentCount(article.stats.likes),
    commentCount: Math.max(0, article.stats.comments), liked: false, collected: false, tags: [...article.tags],
    coverUrl: article.cover?.url ?? images[0]?.sourceUrl ?? '', layoutStyle: article.content.layoutStyle, images,
    author: mapContentAuthor(article), actions: buildContentActions(article, downloadGroups.length > 0), comments: [], recommendations: [], downloadGroups
  }
}
