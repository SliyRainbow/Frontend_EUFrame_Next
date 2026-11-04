import type { ContentArticleDetail } from '../model/content-article'
import type { GameDetailDTO, GamePackageView, GameReleaseView } from '../model/game-detail'
import { inferGameArchitecture, inferGamePlatform, readablePackageName } from '../model/game'
import { buildContentActions, formatContentCount, formatContentDate, mapContentAuthor } from './content-detail-presentation'
import { buildDownloadManifest } from './content-download-manifest'
import { stripLegacyHiddenContentMarkers } from './legacy-shortcodes'

const LEGACY_DOWNLOAD_HEADING = /^(?:下载|游戏下载|资源下载|download)$/i
const HEADING_PATTERN = /<h([1-3])\b[^>]*>[\s\S]*?<\/h\1>/gi

/**
 * Older imports embedded a second download table and WordPress shortcodes in bodyHtml.
 * Canonical packages now own downloads, so keep the actual introduction/screenshots while
 * removing only the obsolete download section and shortcode markers.
 */
export function normalizeLegacyGameBody(html: string, hasPackages: boolean): string {
  let normalized = stripLegacyHiddenContentMarkers(html)
  if (!hasPackages) return normalized

  const headings = [...normalized.matchAll(HEADING_PATTERN)]
  const ranges = headings.flatMap((heading, index) => {
    const label = heading[0]
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/\s+/g, '')
    if (!LEGACY_DOWNLOAD_HEADING.test(label) || heading.index == null) return []
    return [{ start: heading.index, end: headings[index + 1]?.index ?? normalized.length }]
  })

  for (const range of ranges.reverse()) normalized = normalized.slice(0, range.start) + normalized.slice(range.end)
  return normalized.replace(/<p\b[^>]*>\s*<\/p>/gi, '').trim()
}


type GameReleaseContent = Extract<ContentArticleDetail['content'], { kind: 'GAME' }>['releases'][number]

/**
 * 作者选过的平台与架构原样用；老数据记作「其他 / 不区分」时才按文件名推断。
 * 只看文件名不看地址：存储域名（如 *.windows.net）会让推断出错。
 */
function mapPackage(item: GameReleaseContent['packages'][number]): GamePackageView {
  return {
    id: item.id,
    assetId: item.source.id,
    label: item.label.trim(),
    platform: item.platform !== 'OTHER' ? item.platform : inferGamePlatform(item.fileName),
    architecture: item.architecture !== 'ANY' ? item.architecture : inferGameArchitecture(item.fileName),
    url: item.source.url,
    mimeType: item.source.mimeType,
    byteSize: Math.max(0, item.source.byteSize),
    fileName: readablePackageName(item.fileName)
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

export function mapContentArticleToGameDetail(article: ContentArticleDetail): GameDetailDTO {
  if (article.type !== 'GAME' || article.content.kind !== 'GAME') throw new Error('内容不是游戏资源')
  // 没有任何资源的版本不展示：读者只关心能下载什么
  const releases = article.content.releases.map(mapRelease).filter(release => release.packages.length || release.links.length)
  const downloadGroups = buildDownloadManifest(article)
  return {
    id: article.id, type: 'GAME', title: article.title, summary: article.summary, bodyHtml: normalizeLegacyGameBody(article.bodyHtml, releases.length > 0),
    publishedAt: formatContentDate(article.publishedAt),
    views: formatContentCount(article.stats.views), likes: formatContentCount(article.stats.likes),
    commentCount: Math.max(0, article.stats.comments), liked: false, collected: false, tags: [...article.tags],
    coverUrl: article.cover?.url ?? '', coverWidth: article.cover?.width ?? null, coverHeight: article.cover?.height ?? null,
    developer: article.content.developer, engine: article.content.engine,
    releaseDate: formatContentDate(article.content.releaseDate), releases, author: mapContentAuthor(article),
    actions: buildContentActions(article, downloadGroups.length > 0), comments: [], recommendations: [], downloadGroups
  }
}
