import type { ContentArticleDetail, MediaSource } from '../model/content-article'
import type { GameDetailDTO, GamePackageView } from '../model/game-detail'
import { buildContentActions, formatContentCount, formatContentDate, mapContentAuthor } from './content-detail-presentation'
import { buildDownloadManifest } from './content-download-manifest'

const LEGACY_DOWNLOAD_HEADING = /^(?:下载|游戏下载|资源下载|download)$/i
const HEADING_PATTERN = /<h([1-3])\b[^>]*>[\s\S]*?<\/h\1>/gi
const LEGACY_HIDDEN_CONTENT = /\[\/?hidecontent(?:\s+[^\]]*)?\]/gi

/**
 * Older imports embedded a second download table and WordPress shortcodes in bodyHtml.
 * Canonical packages now own downloads, so keep the actual introduction/screenshots while
 * removing only the obsolete download section and shortcode markers.
 */
export function normalizeLegacyGameBody(html: string, hasPackages: boolean): string {
  let normalized = html.replace(LEGACY_HIDDEN_CONTENT, '')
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

function fileName(source: MediaSource): string {
  try {
    const pathname = new URL(source.url, 'https://local.invalid').pathname
    return decodeURIComponent(pathname.split('/').filter(Boolean).at(-1) ?? '')
  } catch {
    return ''
  }
}

function inferPlatform(platform: string, source: MediaSource): string {
  const declared = platform.trim().toUpperCase()
  if (declared && declared !== 'OTHER') return declared
  const hint = `${source.url} ${fileName(source)}`.toLowerCase()
  if (/android|\.apk(?:$|[?#])/.test(hint)) return 'ANDROID'
  if (/ios|iphone|ipad|\.ipa(?:$|[?#])/.test(hint)) return 'IOS'
  if (/linux|appimage|\.deb(?:$|[?#])/.test(hint)) return 'LINUX'
  if (/mac|macos|osx|\.dmg(?:$|[?#])/.test(hint)) return 'MACOS'
  if (/win(?:32|64|arm)?|windows|\.exe(?:$|[?#])/.test(hint)) return 'WINDOWS'
  return declared || 'OTHER'
}

function inferArchitecture(architecture: string, source: MediaSource): string {
  const declared = architecture.trim().toUpperCase()
  if (declared && declared !== 'ANY') return declared
  const hint = `${source.url} ${fileName(source)}`.toLowerCase()
  if (/winarm64|arm64|aarch64/.test(hint)) return 'ARM64'
  if (/winarm|\barm\b/.test(hint)) return 'ARM'
  if (/win64|x86[_-]?64|amd64/.test(hint)) return 'X64'
  if (/win32|x86[_-]?32|i[3-6]86/.test(hint)) return 'X86'
  return declared || 'ANY'
}

function mapPackage(item: Extract<ContentArticleDetail['content'], { kind: 'GAME' }>['packages'][number]): GamePackageView {
  return {
    id: item.id,
    platform: inferPlatform(item.platform, item.source),
    architecture: inferArchitecture(item.architecture, item.source),
    versionName: item.versionName.trim(),
    url: item.source.url,
    mimeType: item.source.mimeType,
    byteSize: Math.max(0, item.source.byteSize),
    fileName: fileName(item.source)
  }
}

export function mapContentArticleToGameDetail(article: ContentArticleDetail): GameDetailDTO {
  if (article.type !== 'GAME' || article.content.kind !== 'GAME') throw new Error('内容不是游戏资源')
  const packages = article.content.packages.map(mapPackage)
  const downloadGroups = buildDownloadManifest(article)
  return {
    id: article.id, type: 'GAME', title: article.title, summary: article.summary, bodyHtml: normalizeLegacyGameBody(article.bodyHtml, packages.length > 0),
    publishedAt: formatContentDate(article.publishedAt), updatedAt: formatContentDate(article.updatedAt),
    views: formatContentCount(article.stats.views), likes: formatContentCount(article.stats.likes),
    commentCount: Math.max(0, article.stats.comments), liked: false, collected: false, tags: [...article.tags],
    coverUrl: article.cover?.url ?? '', developer: article.content.developer, engine: article.content.engine,
    releaseDate: formatContentDate(article.content.releaseDate), packages, author: mapContentAuthor(article),
    actions: buildContentActions(article, downloadGroups.length > 0), comments: [], downloadGroups
  }
}
