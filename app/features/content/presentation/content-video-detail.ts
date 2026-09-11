import type { ContentArticleDetail } from '../model/content-article'
import type { VideoDanmakuDTO, VideoDetailDTO } from '../model/video-detail'
import { buildContentActions, formatContentCount, formatContentDate, formatMediaDuration, mapContentAuthor } from './content-detail-presentation'
import { buildDownloadManifest } from './content-download-manifest'

export function mapContentArticleToVideoDetail(
  article: ContentArticleDetail,
  danmaku: VideoDanmakuDTO[] = []
): VideoDetailDTO {
  if (article.type !== 'VIDEO' || article.content.kind !== 'VIDEO') {
    throw new Error('内容不是视频文章')
  }
  const first = article.content.episodes[0]
  const episodes = article.content.episodes.map((episode, index) => ({
    id: episode.id,
    title: episode.title,
    duration: formatMediaDuration(episode.source.durationMs),
    active: index === 0,
    sourceUrl: episode.source.url
  }))
  const downloadGroups = buildDownloadManifest(article)
  return {
    id: article.id,
    type: 'VIDEO',
    title: article.title,
    publishedAt: formatContentDate(article.publishedAt),
    views: formatContentCount(article.stats.views),
    likes: formatContentCount(article.stats.likes),
    liked: false,
    collected: false,
    description: article.bodyHtml || article.summary,
    tags: [...article.tags],
    taxonomy: [...article.taxonomy],
    player: {
      provider: 'artplayer',
      sourceUrl: first?.source.url ?? '',
      posterUrl: first?.poster?.url ?? article.cover?.url ?? '',
      duration: formatMediaDuration(first?.source.durationMs ?? null),
      danmakuCount: danmaku.length
    },
    author: mapContentAuthor(article),
    actions: buildContentActions(article, downloadGroups.length > 0),
    episodes,
    recommendations: [],
    comments: [],
    danmaku,
    promotionImageUrl: '',
    downloadGroups
  }
}
