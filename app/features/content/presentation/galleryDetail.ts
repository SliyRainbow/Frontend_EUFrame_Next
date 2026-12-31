import type { ContentArticleDetail } from '../model/article'
import type { GalleryDetailDTO, GalleryImageView } from '../model/galleryDetail'
import { buildContentActions, formatContentCount, formatContentDate, mapContentAuthor } from './detailPresentation'
import { buildDownloadManifest } from './downloadManifest'

/** 图集图片的展示视图：作品页与审核台共用。修订稿里新加的图片还没有 id，按位置给一个临时的 */
export function mapGalleryImages(article: ContentArticleDetail): GalleryImageView[] {
  if (article.content.kind !== 'GALLERY') return []
  return article.content.images.map((image) => {
    const thumbnail = image.thumbnail ?? image.source
    return {
      id: image.id || `new:${image.position}`, position: image.position, title: image.title, caption: image.caption,
      altText: image.altText || image.title || article.title, sourceUrl: image.source.url,
      thumbnailUrl: thumbnail.url, thumbnailWidth: thumbnail.width, thumbnailHeight: thumbnail.height,
      width: image.source.width, height: image.source.height
    }
  })
}

export function mapContentArticleToGalleryDetail(article: ContentArticleDetail, locale = 'zh-CN'): GalleryDetailDTO {
  if (article.type !== 'GALLERY' || article.content.kind !== 'GALLERY') throw new Error('内容不是图集作品')
  const images = mapGalleryImages(article)
  if (!images.length && article.cover?.url) {
    images.push({
      id: `cover:${article.cover.id}`, position: 0, title: '', caption: '', altText: article.title,
      sourceUrl: article.cover.url, thumbnailUrl: article.cover.url,
      thumbnailWidth: article.cover.width, thumbnailHeight: article.cover.height, width: article.cover.width, height: article.cover.height
    })
  }
  const downloadGroups = buildDownloadManifest(article)
  return {
    id: article.id, type: 'GALLERY', title: article.title, summary: article.summary, bodyHtml: article.bodyHtml,
    publishedAt: formatContentDate(article.publishedAt),
    views: formatContentCount(article.stats.views, locale), likes: formatContentCount(article.stats.likes, locale),
    commentCount: Math.max(0, article.stats.comments), liked: false, collected: false, tags: [...article.tags],
    taxonomy: [...article.taxonomy],
    coverUrl: article.cover?.url ?? images[0]?.sourceUrl ?? '', layoutStyle: article.content.layoutStyle, images,
    author: mapContentAuthor(article, locale), actions: buildContentActions(article, downloadGroups.length > 0, locale), comments: [], recommendations: [], downloadGroups
  }
}
