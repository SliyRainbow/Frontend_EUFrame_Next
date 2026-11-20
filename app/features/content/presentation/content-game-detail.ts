import type { ContentArticleDetail } from '../model/content-article'
import type { GameDetailView, GamePackageView, GameReleaseView } from '../model/game-detail'
import { buildContentActions, formatContentCount, formatContentDate, mapContentAuthor } from './content-detail-presentation'
import { buildDownloadManifest } from './content-download-manifest'
import { safeImageUrl } from '../../../utils/safe-url'

type GameReleaseContent = Extract<ContentArticleDetail['content'], { kind: 'GAME' }>['releases'][number]

function mapPackage(item: GameReleaseContent['packages'][number]): GamePackageView {
  return {
    id: item.id,
    assetId: item.source.id,
    label: item.label.trim(),
    platform: item.platform,
    architecture: item.architecture,
    url: item.source.url,
    mimeType: item.source.mimeType,
    byteSize: Math.max(0, item.source.byteSize),
    fileName: item.fileName
  }
}

function mapRelease(release: GameReleaseContent): GameReleaseView {
  return {
    id: release.id,
    versionName: release.versionName.trim(),
    releaseDate: formatContentDate(release.releaseDate),
    notes: release.notes.trim(),
    packages: release.packages.map(mapPackage),
    links: release.links.map(link => ({ id: link.id, label: link.label, platform: link.platform, host: link.host }))
  }
}

export function mapContentArticleToGameDetail(article: ContentArticleDetail): GameDetailView {
  if (article.type !== 'GAME' || article.content.kind !== 'GAME') throw new Error('内容不是游戏资源')
  // 读者视图只展示包含可用下载资源的版本。
  const releases = article.content.releases.map(mapRelease).filter(release => release.packages.length || release.links.length)
  const downloadGroups = buildDownloadManifest(article)
  return {
    id: article.id, type: 'GAME', title: article.title, summary: article.summary,
    bodyHtml: article.bodyHtml,
    publishedAt: formatContentDate(article.publishedAt),
    views: formatContentCount(article.stats.views), likes: formatContentCount(article.stats.likes),
    commentCount: Math.max(0, article.stats.comments), liked: false, collected: false, tags: [...article.tags],
    taxonomy: [...article.taxonomy],
    coverUrl: safeImageUrl(article.cover?.url), coverWidth: article.cover?.width ?? null, coverHeight: article.cover?.height ?? null,
    developer: article.content.developer, engine: article.content.engine,
    releaseDate: formatContentDate(article.content.releaseDate), releases, author: mapContentAuthor(article),
    actions: buildContentActions(article, downloadGroups.length > 0), comments: [], recommendations: [], downloadGroups
  }
}
