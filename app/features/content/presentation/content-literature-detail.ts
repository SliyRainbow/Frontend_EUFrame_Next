import type { ContentArticleDetail } from '../model/content-article'
import type { LiteratureDetailDTO } from '../model/literature-detail'
import {
  buildContentActions,
  formatContentCount,
  formatContentDate,
  mapContentAuthor
} from './content-detail-presentation'
import { buildDownloadManifest } from './content-download-manifest'

export function mapContentArticleToLiteratureDetail(article: ContentArticleDetail): LiteratureDetailDTO {
  if (article.type !== 'LITERATURE' || article.content.kind !== 'LITERATURE') {
    throw new Error('内容不是文学作品')
  }

  const downloadGroups = buildDownloadManifest(article)
  return {
    id: article.id,
    type: 'LITERATURE',
    title: article.title,
    summary: article.summary,
    bodyHtml: article.bodyHtml,
    publishedAt: formatContentDate(article.publishedAt),
    updatedAt: formatContentDate(article.updatedAt),
    views: formatContentCount(article.stats.views),
    likes: formatContentCount(article.stats.likes),
    commentCount: Math.max(0, article.stats.comments),
    liked: false,
    collected: false,
    tags: [...article.tags],
    coverUrl: article.cover?.url ?? '',
    wordCount: Math.max(0, article.content.wordCount),
    readingMinutes: Math.max(0, article.content.readingMinutes),
    author: mapContentAuthor(article),
    actions: buildContentActions(article, downloadGroups.length > 0),
    comments: [],
    downloadGroups
  }
}
