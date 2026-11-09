import type { ContentArticleDetail, MediaSource } from '../model/content-article'
import type { DownloadLink, DownloadResource, MediaDownloadResource, DownloadResourceGroup, DownloadResourceKind, LiteratureExportFormat } from '../model/content-download'
import { inferGameArchitecture, inferGamePlatform, knownLinkHostName, readablePackageName } from '../model/game'
import { formatContentDate } from './content-detail-presentation'

type DraftResource = Omit<MediaDownloadResource, 'key'>
type GameRelease = Extract<ContentArticleDetail['content'], { kind: 'GAME' }>['releases'][number]

function pick(source: MediaSource, kind: DownloadResourceKind, labelKey: string, labelText?: string): DraftResource {
  return {
    assetId: String(source.id),
    kind,
    labelKey,
    byteSize: Math.max(0, source.byteSize),
    ...(labelText ? { labelText } : {})
  }
}

/** 作者选的平台与架构原样用；老数据记作「其他 / 不区分」时按文件名推断，与详情页一致 */
function gamePackage(item: GameRelease['packages'][number]): DraftResource {
  return {
    ...pick(item.source, 'archive', 'download.resource.archive', item.label.trim() || readablePackageName(item.fileName) || undefined),
    platform: item.platform !== 'OTHER' ? item.platform : inferGamePlatform(item.fileName),
    architecture: item.architecture !== 'ANY' ? item.architecture : inferGameArchitecture(item.fileName)
  }
}

/** 名称已是网盘名（常见写法）时给出域名，读者知道链接去哪；名称是自定义的就给网盘名 */
function gameLink(link: GameRelease['links'][number]): DownloadLink {
  const siteName = knownLinkHostName(link.host)
  const named = siteName && siteName.toLocaleLowerCase() !== link.label.trim().toLocaleLowerCase()
  return { id: link.id, label: link.label, destination: named ? siteName : link.host, platform: link.platform, downloadPolicy: link.downloadPolicy }
}

/**
 * 把一篇内容详情投影成「可下载资源分组」。主媒介分组排在最前（弹窗默认勾选它），
 * 封面/字幕/歌词等附属资源排在后面。资源键在分组内以序号保证唯一。
 *
 * 文学使用已发布章节的按需导出，文件不注册为用户上传资源。
 */
export function buildDownloadManifest(article: ContentArticleDetail): DownloadResourceGroup[] {
  const groups: DownloadResourceGroup[] = []
  const add = (key: string, labelKey: string, drafts: DraftResource[]) => {
    if (drafts.length) {
      groups.push({ key, labelKey, resources: drafts.map((draft, index) => ({ ...draft, key: `${key}:${index}` })) })
    }
  }

  const content = article.content
  switch (content.kind) {
    case 'VIDEO': {
      const videos: DraftResource[] = []
      const posters: DraftResource[] = []
      const subtitles: DraftResource[] = []
      content.episodes.forEach((episode, index) => {
        const label = episode.title || (content.episodes.length > 1 ? `#${episode.position || index + 1}` : undefined)
        videos.push(pick(episode.source, 'video', 'download.resource.video', label))
        if (episode.poster) posters.push(pick(episode.poster, 'image', 'download.resource.poster', label))
        episode.subtitles.forEach(subtitle =>
          subtitles.push(pick(subtitle.source, 'subtitle', 'download.resource.subtitle', subtitle.label || subtitle.languageTag)))
      })
      add('video', 'download.groups.video', videos)
      add('subtitle', 'download.groups.subtitle', subtitles)
      add('poster', 'download.groups.poster', posters)
      break
    }
    case 'MUSIC': {
      const audio: DraftResource[] = []
      const lyrics: DraftResource[] = []
      content.tracks.forEach((track, index) => {
        audio.push(pick(track.source, 'audio', 'download.resource.audio', track.title || `#${track.position || index + 1}`))
        track.lyrics.forEach(line => {
          if (line.source) lyrics.push(pick(line.source, 'lyrics', 'download.resource.lyrics', line.languageTag || undefined))
        })
      })
      add('audio', 'download.groups.audio', audio)
      add('lyrics', 'download.groups.lyrics', lyrics)
      break
    }
    case 'GALLERY': {
      const images = content.images.map((image, index) =>
        pick(image.source, 'image', 'download.resource.image', image.title || `#${image.position || index + 1}`))
      add('image', 'download.groups.image', images)
      break
    }
    case 'GAME': {
      // 一个版本一组：版本号与日期作标题，站内文件、网盘链接与版本说明都在组里；什么都没有的版本不列
      content.releases.forEach((release) => {
        const links = release.links.map(gameLink)
        if (!release.packages.length && !links.length) return
        const key = `release-${release.id}`
        const labelText = [release.versionName.trim(), formatContentDate(release.releaseDate)].filter(Boolean).join(' · ')
        groups.push({
          key,
          labelKey: 'download.groups.archive',
          ...(labelText ? { labelText } : {}),
          resources: release.packages.map((item, index) => ({ ...gamePackage(item), key: `${key}:${index}` })),
          ...(links.length ? { links } : {}),
          ...(release.notes.trim() ? { notes: release.notes.trim() } : {})
        })
      })
      break
    }
    case 'LITERATURE': {
      if (content.chapters.length) {
        const formats: LiteratureExportFormat[] = ['EPUB', 'TXT', 'MOBI']
        groups.push({ key: 'ebook', labelKey: 'download.groups.ebook', resources: formats.map(format => ({
          key: `ebook:${format}`, kind: 'document', labelKey: `download.ebook.${format}`, byteSize: 0,
          ebook: { articleId: String(article.id), format }
        })) })
      }
      break
    }
  }

  // 封面作为附属下载项：仅在已有主媒介时追加，绝不产出"只有封面"的下载入口
  // （否则无资源包的游戏会出现一个只给封面的误导性下载按钮）。
  if (groups.length > 0 && article.cover) {
    add('cover', 'download.groups.cover', [pick(article.cover, 'image', 'download.resource.cover')])
  }

  return applyDownloadSettings(article, groups)
}

function applyDownloadSettings(article: ContentArticleDetail, groups: DownloadResourceGroup[]): DownloadResourceGroup[] {
  if (!article.downloads) return groups
  const settings = article.downloads
  const resources = new Map(settings.resources.map(resource => [resource.assetId, resource]))
  const used = new Set<string>()
  const result: DownloadResourceGroup[] = groups.map(group => ({ ...group, resources: group.resources.flatMap<DownloadResource>(resource => {
    if (resource.ebook) return [{ ...resource, policy: settings.ebookPolicy, allowed: settings.ebookAllowed }]
    const config = resources.get(resource.assetId)
    if (!config || used.has(resource.assetId)) return []
    used.add(resource.assetId)
    return [{ ...resource, articleId: article.id, policy: config.policy, allowed: config.allowed }]
  }) })).filter(group => group.resources.length || group.links?.length)
  const kinds: Record<string, DownloadResourceKind> = { VIDEO: 'video', AUDIO: 'audio', IMAGE: 'image',
    SUBTITLE: 'subtitle', LYRICS: 'lyrics', ARCHIVE: 'archive', DOCUMENT: 'document' }
  const attachments = settings.resources.filter(resource => !used.has(resource.assetId)).map(resource => ({
    key: `attachment:${resource.assetId}`, assetId: resource.assetId, articleId: article.id,
    kind: kinds[resource.kind] ?? 'document', labelKey: 'download.settings.attachment', labelText: resource.filename,
    byteSize: resource.byteSize, policy: resource.policy, allowed: resource.allowed
  }))
  if (attachments.length) result.push({ key: 'attachments', labelKey: 'download.settings.attachments', resources: attachments })
  return result
}
