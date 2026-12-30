import type { ContentArticleDetail } from '../model/article'
import type { GameDetailView, GamePackageView, GameReleaseView, GameShowcaseItemView } from '../model/gameDetail'
import { buildContentActions, formatContentCount, formatContentDate, mapContentAuthor } from './detailPresentation'
import { buildDownloadManifest } from './downloadManifest'
import { safeImageUrl, safeMediaUrl } from '../../../utils/safeUrl'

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

/**
 * 组装游戏详情首屏轮播序列：
 * 1. 宣传视频排在最前；
 * 2. 投稿主封面紧随视频之后（若宣传截图中已含同一资产或同一地址则原地去重，避免重复出现两遍封面）；
 * 3. 其余实机截图按作者设定的 position 顺序排列。
 */
export function buildGameShowcaseMedia(article: ContentArticleDetail): GameShowcaseItemView[] {
  if (article.type !== 'GAME' || article.content.kind !== 'GAME') return []
  const coverUrl = safeImageUrl(article.cover?.url)
  const coverId = article.cover?.id ?? ''
  const rawItems = [...(article.content.media ?? [])].sort((a, b) => a.position - b.position)

  const videos: GameShowcaseItemView[] = []
  const images: GameShowcaseItemView[] = []
  const seenAssets = new Set<string>()
  const seenUrls = new Set<string>()
  let coverIncludedInPromotions = false

  for (const entry of rawItems) {
    const mime = (entry.source.mimeType ?? '').toLowerCase()
    const isVideo = mime.startsWith('video/')
    const isImage = mime.startsWith('image/')
    if (!isVideo && !isImage) continue

    const url = isVideo ? safeMediaUrl(entry.source.url) : safeImageUrl(entry.source.url)
    if (!url) continue
    const assetId = entry.source.id
    if ((assetId && seenAssets.has(assetId)) || seenUrls.has(url)) continue
    if (assetId) seenAssets.add(assetId)
    seenUrls.add(url)

    const matchesCover = isImage && Boolean(
      (coverId && assetId === coverId) || (coverUrl && url === coverUrl)
    )
    if (matchesCover) coverIncludedInPromotions = true

    const view: GameShowcaseItemView = {
      id: `${isVideo ? 'video' : 'image'}-${assetId || entry.position}`,
      assetId,
      kind: isVideo ? 'video' : 'image',
      url,
      mimeType: entry.source.mimeType,
      label: entry.label.trim(),
      width: entry.source.width,
      height: entry.source.height,
      durationMs: entry.source.durationMs,
      ...(matchesCover ? { isCover: true } : {})
    }

    if (isVideo) videos.push(view)
    else images.push(view)
  }

  const orderedImages: GameShowcaseItemView[] = []
  if (coverUrl && article.cover && !coverIncludedInPromotions) {
    orderedImages.push({
      id: `cover-${coverId || 'main'}`,
      assetId: coverId,
      kind: 'image',
      url: coverUrl,
      mimeType: article.cover.mimeType || 'image/jpeg',
      label: '',
      width: article.cover.width,
      height: article.cover.height,
      durationMs: null,
      isCover: true
    })
  }
  orderedImages.push(...images)

  const fallbackPoster = coverUrl || orderedImages[0]?.url || ''
  const videosWithPoster = videos.map(video => ({
    ...video,
    ...(fallbackPoster ? { posterUrl: fallbackPoster } : {})
  }))

  return [...videosWithPoster, ...orderedImages]
}

export function mapContentArticleToGameDetail(article: ContentArticleDetail, locale = 'zh-CN'): GameDetailView {
  if (article.type !== 'GAME' || article.content.kind !== 'GAME') throw new Error('内容不是游戏资源')
  // 读者视图只展示包含可用下载资源的版本。
  const releases = article.content.releases.map(mapRelease).filter(release => release.packages.length || release.links.length)
  const downloadGroups = buildDownloadManifest(article)
  const media = buildGameShowcaseMedia(article)
  return {
    id: article.id, type: 'GAME', title: article.title, summary: article.summary,
    bodyHtml: article.bodyHtml,
    publishedAt: formatContentDate(article.publishedAt),
    views: formatContentCount(article.stats.views, locale), likes: formatContentCount(article.stats.likes, locale),
    commentCount: Math.max(0, article.stats.comments), liked: false, collected: false, tags: [...article.tags],
    taxonomy: [...article.taxonomy],
    coverUrl: safeImageUrl(article.cover?.url), coverWidth: article.cover?.width ?? null, coverHeight: article.cover?.height ?? null,
    media,
    developer: article.content.developer, engine: article.content.engine,
    releaseDate: formatContentDate(article.content.releaseDate), releases, author: mapContentAuthor(article, locale),
    actions: buildContentActions(article, downloadGroups.length > 0, locale), comments: [], recommendations: [], downloadGroups
  }
}
