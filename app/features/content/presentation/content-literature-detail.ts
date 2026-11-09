import { contentFacts } from './content-facts'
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
  const chapters = article.content.chapters
  // 按时间比较而不是按字符串：时间戳的小数位数不一，字符串比较会把 …00Z 排在 …00.5Z 之后
  const latestChapterAt = chapters.reduce<string | null>((latest, chapter) => {
    if (!chapter.publishedAt) return latest
    return latest === null || Date.parse(chapter.publishedAt) > Date.parse(latest) ? chapter.publishedAt : latest
  }, null)
  return {
    id: article.id,
    type: 'LITERATURE',
    title: article.title,
    summary: article.summary,
    bodyHtml: article.bodyHtml,
    publishedAt: formatContentDate(article.publishedAt),
    views: formatContentCount(article.stats.views),
    likes: formatContentCount(article.stats.likes),
    commentCount: Math.max(0, article.stats.comments),
    liked: false,
    collected: false,
    tags: [...article.tags], facts: contentFacts(article),
    coverUrl: article.cover?.url ?? '',
    coverWidth: article.cover?.width ?? null,
    coverHeight: article.cover?.height ?? null,
    wordCount: Math.max(0, article.content.wordCount),
    readingMinutes: Math.max(0, article.content.readingMinutes),
    chapters: chapters.map(chapter => ({
      id: chapter.id, title: chapter.title, wordCount: Math.max(0, chapter.wordCount), publishedAt: formatContentDate(chapter.publishedAt)
    })),
    latestChapterAt: formatContentDate(latestChapterAt),
    inlineChapter: null,
    author: mapContentAuthor(article),
    actions: buildContentActions(article, downloadGroups.length > 0),
    comments: [],
    recommendations: [],
    downloadGroups
  }
}
